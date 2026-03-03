/**
 * [INPUT]: 依赖 UdpPeerConfig 与 PayloadInput，依赖 NetworkState 维护 UDP 节点句柄
 * [OUTPUT]: 对外提供 UDP 节点创建发送关闭能力，并上报单播广播收发事件
 * [POS]: net 模块的 UDP 执行器，统一连接无状态通信行为
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
use std::sync::Arc;

use anyhow::{anyhow, Context, Result};
use tauri::AppHandle;
use tokio::{
    net::UdpSocket,
    sync::watch,
};
use tracing::{error, info};

use crate::net::{
    codec::{decode_payload, frame_from_bytes},
    emit,
    state::{NetworkState, UdpPeerHandle},
    types::{
        EventAction, NetEvent, PayloadInput, TransportKind, UdpPeerConfig,
    },
};

pub async fn create_peer(
    app: AppHandle,
    state: Arc<NetworkState>,
    config: UdpPeerConfig,
) -> Result<String> {
    let peer_id = state.allocate_id("udp");
    let bind_addr = format!("{}:{}", config.bind_host, config.bind_port);
    let socket = Arc::new(
        UdpSocket::bind(&bind_addr)
            .await
            .with_context(|| format!("UDP 绑定失败: {bind_addr}"))?,
    );

    socket
        .set_broadcast(config.broadcast)
        .with_context(|| "UDP 广播参数设置失败")?;

    let (stop_tx, stop_rx) = watch::channel(false);

    {
        let mut peers = state.udp_peers.lock().await;
        peers.insert(
            peer_id.clone(),
            UdpPeerHandle {
                socket: socket.clone(),
                stop_tx: stop_tx.clone(),
            },
        );
    }

    info!("udp节点创建: {peer_id}");
    emit(
        &app,
        NetEvent::info(
            TransportKind::Udp,
            peer_id.clone(),
            EventAction::Listening,
            format!("UDP 已绑定 {bind_addr}"),
        ),
    );

    tokio::spawn(run_udp_task(
        app,
        state,
        peer_id.clone(),
        socket,
        stop_rx,
    ));

    Ok(peer_id)
}

pub async fn send_udp_data(
    app: &AppHandle,
    state: Arc<NetworkState>,
    peer_id: &str,
    target_host: &str,
    target_port: u16,
    payload: PayloadInput,
) -> Result<()> {
    let socket = {
        let peers = state.udp_peers.lock().await;
        peers
            .get(peer_id)
            .map(|handle| handle.socket.clone())
            .ok_or_else(|| anyhow!("UDP 节点不存在: {peer_id}"))?
    };

    let bytes = decode_payload(&payload)?;
    let target = format!("{}:{}", target_host, target_port);
    socket
        .send_to(&bytes, &target)
        .await
        .with_context(|| format!("UDP 发送失败: {target}"))?;

    emit(
        app,
        NetEvent::info(
            TransportKind::Udp,
            peer_id.to_string(),
            EventAction::Sent,
            "发送UDP数据",
        )
        .with_peer(target)
        .with_frame(frame_from_bytes(&bytes)),
    );

    Ok(())
}

pub async fn close_udp_peer(state: Arc<NetworkState>, peer_id: &str) -> Result<()> {
    let handle = {
        let mut peers = state.udp_peers.lock().await;
        peers
            .remove(peer_id)
            .ok_or_else(|| anyhow!("UDP 节点不存在: {peer_id}"))?
    };

    let _ = handle.stop_tx.send(true);
    info!("udp节点关闭: {peer_id}");
    Ok(())
}

async fn run_udp_task(
    app: AppHandle,
    state: Arc<NetworkState>,
    peer_id: String,
    socket: Arc<UdpSocket>,
    mut stop_rx: watch::Receiver<bool>,
) {
    let mut buffer = [0_u8; 65535];

    loop {
        tokio::select! {
            changed = stop_rx.changed() => {
                if changed.is_err() || *stop_rx.borrow() {
                    break;
                }
            }
            received = socket.recv_from(&mut buffer) => {
                match received {
                    Ok((count, src_addr)) => {
                        emit(
                            &app,
                            NetEvent::info(
                                TransportKind::Udp,
                                peer_id.clone(),
                                EventAction::Received,
                                "收到UDP数据",
                            )
                            .with_peer(src_addr.to_string())
                            .with_frame(frame_from_bytes(&buffer[..count])),
                        );
                    }
                    Err(err) => {
                        error!("udp接收失败: {err}");
                        emit(
                            &app,
                            NetEvent::error(
                                TransportKind::Udp,
                                peer_id.clone(),
                                EventAction::Error,
                                format!("UDP 接收失败: {err}"),
                            ),
                        );
                    }
                }
            }
        }
    }

    {
        let mut peers = state.udp_peers.lock().await;
        peers.remove(&peer_id);
    }

    emit(
        &app,
        NetEvent::info(
            TransportKind::Udp,
            peer_id,
            EventAction::Closed,
            "UDP 节点已关闭",
        ),
    );
}
