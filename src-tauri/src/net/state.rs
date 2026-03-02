/**
 * [INPUT]: 依赖 Tokio 的 Mutex/mpsc/watch，依赖会话快照类型输出契约
 * [OUTPUT]: 对外提供全局 NetworkState 与各传输层句柄存储
 * [POS]: net 子系统的状态真相源，约束并发读写与会话索引
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
use std::{collections::HashMap, sync::atomic::AtomicU64, sync::atomic::Ordering, sync::Arc};

use tokio::{
    net::UdpSocket,
    sync::{mpsc, watch, Mutex},
};

use crate::net::types::{SessionSnapshot, TcpServerSnapshot};

#[derive(Debug)]
pub struct TcpClientHandle {
    pub tx: mpsc::Sender<Vec<u8>>,
    pub stop_tx: watch::Sender<bool>,
}

#[derive(Debug)]
pub struct TcpServerHandle {
    pub stop_tx: watch::Sender<bool>,
    pub clients: Arc<Mutex<HashMap<String, mpsc::Sender<Vec<u8>>>>>,
}

#[derive(Debug)]
pub struct UdpPeerHandle {
    pub socket: Arc<UdpSocket>,
    pub stop_tx: watch::Sender<bool>,
}

#[derive(Debug, Default)]
pub struct NetworkState {
    pub tcp_clients: Mutex<HashMap<String, TcpClientHandle>>,
    pub tcp_servers: Mutex<HashMap<String, TcpServerHandle>>,
    pub udp_peers: Mutex<HashMap<String, UdpPeerHandle>>,
    sequence: AtomicU64,
}

impl NetworkState {
    pub fn allocate_id(&self, prefix: &str) -> String {
        let next = self.sequence.fetch_add(1, Ordering::Relaxed) + 1;
        format!("{prefix}-{next}")
    }

    pub async fn session_snapshot(&self) -> SessionSnapshot {
        let tcp_clients = self.tcp_clients.lock().await;
        let tcp_servers = self.tcp_servers.lock().await;
        let udp_peers = self.udp_peers.lock().await;

        let mut tcp_server_list = Vec::with_capacity(tcp_servers.len());
        for (id, handle) in tcp_servers.iter() {
            let clients = handle.clients.lock().await;
            tcp_server_list.push(TcpServerSnapshot {
                id: id.clone(),
                client_ids: clients.keys().cloned().collect(),
            });
        }

        SessionSnapshot {
            tcp_client_ids: tcp_clients.keys().cloned().collect(),
            tcp_servers: tcp_server_list,
            udp_peer_ids: udp_peers.keys().cloned().collect(),
        }
    }
}
