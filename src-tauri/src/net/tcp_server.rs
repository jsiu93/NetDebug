/**
 * [INPUT]: 依赖 TcpServerConfig 与 PayloadInput，依赖 NetworkState 维护服务端和客户端句柄
 * [OUTPUT]: 对外提供 TCP Server 启停与定向发送能力，并推送多客户端事件
 * [POS]: net 模块的服务端执行器，负责监听生命周期与会话路由
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
use std::{collections::HashMap, sync::atomic::AtomicU64, sync::atomic::Ordering, sync::Arc};

use anyhow::{anyhow, Context, Result};
use tauri::AppHandle;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{tcp::OwnedReadHalf, tcp::OwnedWriteHalf, TcpListener},
    sync::{mpsc, watch, Mutex},
};
use tracing::{error, info};

use crate::net::{
    codec::{decode_payload, frame_from_bytes},
    emit,
    state::{NetworkState, TcpServerHandle},
    types::{
        EventAction, NetEvent, PayloadInput, TcpServerConfig, TransportKind,
    },
};

type ClientMap = Arc<Mutex<HashMap<String, mpsc::Sender<Vec<u8>>>>>;

pub async fn start_server(
    app: AppHandle,
    state: Arc<NetworkState>,
    config: TcpServerConfig,
) -> Result<String> {
    let server_id = state.allocate_id("tcps");
    let bind_addr = format!("{}:{}", config.bind_host, config.bind_port);
    let listener = TcpListener::bind(&bind_addr)
        .await
        .with_context(|| format!("监听失败: {bind_addr}"))?;

    let clients: ClientMap = Arc::new(Mutex::new(HashMap::new()));
    let (stop_tx, stop_rx) = watch::channel(false);

    {
        let mut servers = state.tcp_servers.lock().await;
        servers.insert(
            server_id.clone(),
            TcpServerHandle {
                stop_tx: stop_tx.clone(),
                clients: clients.clone(),
            },
        );
    }

    info!("tcp服务端启动: {server_id}");
    emit(
        &app,
        NetEvent::info(
            TransportKind::TcpServer,
            server_id.clone(),
            EventAction::Listening,
            format!("监听中 {bind_addr}"),
        ),
    );

    tokio::spawn(run_server_task(
        app,
        state,
        server_id.clone(),
        listener,
        clients,
        stop_rx,
    ));

    Ok(server_id)
}

pub async fn send_server_client_data(
    state: Arc<NetworkState>,
    server_id: &str,
    client_id: &str,
    payload: PayloadInput,
) -> Result<()> {
    let bytes = decode_payload(&payload)?;
    let sender = {
        let servers = state.tcp_servers.lock().await;
        let handle = servers
            .get(server_id)
            .ok_or_else(|| anyhow!("TCP 服务端不存在: {server_id}"))?;
        let clients = handle.clients.lock().await;
        clients
            .get(client_id)
            .cloned()
            .ok_or_else(|| anyhow!("TCP 客户端不存在: {client_id}"))?
    };

    sender
        .send(bytes)
        .await
        .with_context(|| format!("客户端发送队列已关闭: {client_id}"))
}

pub async fn stop_server(state: Arc<NetworkState>, server_id: &str) -> Result<()> {
    let handle = {
        let mut servers = state.tcp_servers.lock().await;
        servers
            .remove(server_id)
            .ok_or_else(|| anyhow!("TCP 服务端不存在: {server_id}"))?
    };

    let _ = handle.stop_tx.send(true);
    info!("tcp服务端关闭: {server_id}");
    Ok(())
}

async fn run_server_task(
    app: AppHandle,
    state: Arc<NetworkState>,
    server_id: String,
    listener: TcpListener,
    clients: ClientMap,
    mut stop_rx: watch::Receiver<bool>,
) {
    let sequence = Arc::new(AtomicU64::new(0));

    loop {
        tokio::select! {
            changed = stop_rx.changed() => {
                if changed.is_err() || *stop_rx.borrow() {
                    break;
                }
            }
            accepted = listener.accept() => {
                match accepted {
                    Ok((stream, peer_addr)) => {
                        let client_id = format!(
                            "{}-c{}",
                            server_id,
                            sequence.fetch_add(1, Ordering::Relaxed) + 1
                        );
                        let peer_text = peer_addr.to_string();
                        let (reader, writer) = stream.into_split();
                        let (tx, rx) = mpsc::channel::<Vec<u8>>(512);

                        {
                            let mut map = clients.lock().await;
                            map.insert(client_id.clone(), tx);
                        }

                        emit(
                            &app,
                            NetEvent::info(
                                TransportKind::TcpServer,
                                server_id.clone(),
                                EventAction::Connected,
                                format!("客户端已接入 {peer_text}"),
                            )
                            .with_peer(client_id.clone()),
                        );

                        tokio::spawn(run_server_client_task(
                            app.clone(),
                            server_id.clone(),
                            client_id,
                            peer_text,
                            clients.clone(),
                            reader,
                            writer,
                            rx,
                            stop_rx.clone(),
                        ));
                    }
                    Err(err) => {
                        error!("tcp服务端accept失败: {err}");
                        emit(
                            &app,
                            NetEvent::error(
                                TransportKind::TcpServer,
                                server_id.clone(),
                                EventAction::Error,
                                format!("接入失败: {err}"),
                            ),
                        );
                    }
                }
            }
        }
    }

    {
        let mut servers = state.tcp_servers.lock().await;
        servers.remove(&server_id);
    }

    emit(
        &app,
        NetEvent::info(
            TransportKind::TcpServer,
            server_id,
            EventAction::Closed,
            "服务端任务已结束",
        ),
    );
}

#[allow(clippy::too_many_arguments)]
async fn run_server_client_task(
    app: AppHandle,
    server_id: String,
    client_id: String,
    peer_text: String,
    clients: ClientMap,
    mut reader: OwnedReadHalf,
    mut writer: OwnedWriteHalf,
    mut rx: mpsc::Receiver<Vec<u8>>,
    mut stop_rx: watch::Receiver<bool>,
) {
    let mut read_buf = [0_u8; 4096];

    loop {
        tokio::select! {
            changed = stop_rx.changed() => {
                if changed.is_err() || *stop_rx.borrow() {
                    break;
                }
            }
            outbound = rx.recv() => {
                match outbound {
                    Some(bytes) => {
                        if let Err(err) = writer.write_all(&bytes).await {
                            emit(
                                &app,
                                NetEvent::error(
                                    TransportKind::TcpServer,
                                    server_id.clone(),
                                    EventAction::Error,
                                    format!("向客户端发送失败: {err}"),
                                )
                                .with_peer(client_id.clone()),
                            );
                            break;
                        }
                        emit(
                            &app,
                            NetEvent::info(
                                TransportKind::TcpServer,
                                server_id.clone(),
                                EventAction::Sent,
                                "向客户端发送成功",
                            )
                            .with_peer(client_id.clone())
                            .with_frame(frame_from_bytes(&bytes)),
                        );
                    }
                    None => break,
                }
            }
            inbound = reader.read(&mut read_buf) => {
                match inbound {
                    Ok(0) => break,
                    Ok(count) => {
                        emit(
                            &app,
                            NetEvent::info(
                                TransportKind::TcpServer,
                                server_id.clone(),
                                EventAction::Received,
                                "收到客户端数据",
                            )
                            .with_peer(client_id.clone())
                            .with_frame(frame_from_bytes(&read_buf[..count])),
                        );
                    }
                    Err(err) => {
                        emit(
                            &app,
                            NetEvent::error(
                                TransportKind::TcpServer,
                                server_id.clone(),
                                EventAction::Error,
                                format!("读取客户端失败: {err}"),
                            )
                            .with_peer(client_id.clone()),
                        );
                        break;
                    }
                }
            }
        }
    }

    {
        let mut map = clients.lock().await;
        map.remove(&client_id);
    }

    emit(
        &app,
        NetEvent::info(
            TransportKind::TcpServer,
            server_id,
            EventAction::Disconnected,
            format!("客户端断开 {peer_text}"),
        )
        .with_peer(client_id),
    );
}
