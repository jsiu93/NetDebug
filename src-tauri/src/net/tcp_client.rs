/**
 * [INPUT]: 依赖 TcpClientConfig 与 PayloadInput，依赖 NetworkState 提供会话句柄存储
 * [OUTPUT]: 对外提供 TCP Client 的创建发送关闭能力，并持续发射连接事件
 * [POS]: net 模块的客户端执行器，负责自动重连与心跳维持
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
use std::{sync::Arc, time::Duration};

use anyhow::{anyhow, Context, Result};
use tauri::AppHandle;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpStream,
    sync::{mpsc, watch},
    time::{sleep, Instant},
};
use tracing::{error, info};

use crate::net::{
    codec::{decode_payload, frame_from_bytes},
    emit,
    state::{NetworkState, TcpClientHandle},
    types::{
        EventAction, NetEvent, PayloadInput, TcpClientConfig, TransportKind,
    },
};

pub async fn create_client(
    app: AppHandle,
    state: Arc<NetworkState>,
    config: TcpClientConfig,
) -> Result<String> {
    let session_id = state.allocate_id("tcpc");
    let (tx, rx) = mpsc::channel::<Vec<u8>>(512);
    let (stop_tx, stop_rx) = watch::channel(false);

    {
        let mut clients = state.tcp_clients.lock().await;
        clients.insert(
            session_id.clone(),
            TcpClientHandle {
                tx,
                stop_tx: stop_tx.clone(),
            },
        );
    }

    info!("tcp客户端创建: {session_id}");
    emit(
        &app,
        NetEvent::info(
            TransportKind::TcpClient,
            session_id.clone(),
            EventAction::Connected,
            "客户端任务已启动",
        ),
    );

    tokio::spawn(run_client_task(
        app,
        state,
        session_id.clone(),
        config,
        rx,
        stop_rx,
    ));

    Ok(session_id)
}

pub async fn send_client_data(
    state: Arc<NetworkState>,
    session_id: &str,
    payload: PayloadInput,
) -> Result<()> {
    let bytes = decode_payload(&payload)?;
    let sender = {
        let clients = state.tcp_clients.lock().await;
        clients
            .get(session_id)
            .map(|handle| handle.tx.clone())
            .ok_or_else(|| anyhow!("TCP 客户端不存在: {session_id}"))?
    };

    sender
        .send(bytes)
        .await
        .with_context(|| format!("TCP 客户端发送队列已关闭: {session_id}"))
}

pub async fn close_client(state: Arc<NetworkState>, session_id: &str) -> Result<()> {
    let handle = {
        let mut clients = state.tcp_clients.lock().await;
        clients
            .remove(session_id)
            .ok_or_else(|| anyhow!("TCP 客户端不存在: {session_id}"))?
    };

    let _ = handle.stop_tx.send(true);
    info!("tcp客户端关闭: {session_id}");
    Ok(())
}

async fn run_client_task(
    app: AppHandle,
    state: Arc<NetworkState>,
    session_id: String,
    config: TcpClientConfig,
    mut rx: mpsc::Receiver<Vec<u8>>,
    mut stop_rx: watch::Receiver<bool>,
) {
    let address = format!("{}:{}", config.host, config.port);
    let reconnect_delay_ms = config.reconnect_delay_ms.max(200);
    let reconnect_delay = Duration::from_millis(reconnect_delay_ms);

    let heartbeat_payload = match config
        .heartbeat
        .as_ref()
        .map(|cfg| decode_payload(&cfg.payload))
        .transpose()
    {
        Ok(payload) => payload,
        Err(err) => {
            error!("心跳配置无效: {err}");
            emit(
                &app,
                NetEvent::error(
                    TransportKind::TcpClient,
                    session_id.clone(),
                    EventAction::Error,
                    format!("心跳配置无效: {err}"),
                ),
            );
            cleanup_client(state, &session_id).await;
            return;
        }
    };

    'outer: loop {
        if *stop_rx.borrow() {
            break;
        }

        match TcpStream::connect(&address).await {
            Ok(stream) => {
                info!("tcp客户端连接成功: {session_id}");
                emit(
                    &app,
                    NetEvent::info(
                        TransportKind::TcpClient,
                        session_id.clone(),
                        EventAction::Connected,
                        format!("已连接 {address}"),
                    ),
                );

                let (mut reader, mut writer) = stream.into_split();
                let mut read_buf = [0_u8; 4096];

                let mut heartbeat_timer = config.heartbeat.as_ref().map(|cfg| {
                    let interval = Duration::from_millis(cfg.interval_ms.max(300));
                    tokio::time::interval_at(Instant::now() + interval, interval)
                });

                loop {
                    tokio::select! {
                        changed = stop_rx.changed() => {
                            if changed.is_err() || *stop_rx.borrow() {
                                break 'outer;
                            }
                        }
                        incoming = rx.recv() => {
                            match incoming {
                                Some(bytes) => {
                                    if let Err(err) = writer.write_all(&bytes).await {
                                        error!("tcp客户端发送失败: {err}");
                                        emit(
                                            &app,
                                            NetEvent::error(
                                                TransportKind::TcpClient,
                                                session_id.clone(),
                                                EventAction::Error,
                                                format!("发送失败: {err}"),
                                            ),
                                        );
                                        break;
                                    }
                                    emit(
                                        &app,
                                        NetEvent::info(
                                            TransportKind::TcpClient,
                                            session_id.clone(),
                                            EventAction::Sent,
                                            "发送数据成功",
                                        )
                                        .with_frame(frame_from_bytes(&bytes)),
                                    );
                                }
                                None => {
                                    break 'outer;
                                }
                            }
                        }
                        read_res = reader.read(&mut read_buf) => {
                            match read_res {
                                Ok(0) => {
                                    emit(
                                        &app,
                                        NetEvent::info(
                                            TransportKind::TcpClient,
                                            session_id.clone(),
                                            EventAction::Disconnected,
                                            "远端关闭连接",
                                        ),
                                    );
                                    break;
                                }
                                Ok(count) => {
                                    let frame = frame_from_bytes(&read_buf[..count]);
                                    emit(
                                        &app,
                                        NetEvent::info(
                                            TransportKind::TcpClient,
                                            session_id.clone(),
                                            EventAction::Received,
                                            "收到数据",
                                        )
                                        .with_frame(frame),
                                    );
                                }
                                Err(err) => {
                                    error!("tcp客户端读取失败: {err}");
                                    emit(
                                        &app,
                                        NetEvent::error(
                                            TransportKind::TcpClient,
                                            session_id.clone(),
                                            EventAction::Error,
                                            format!("读取失败: {err}"),
                                        ),
                                    );
                                    break;
                                }
                            }
                        }
                        _ = async {
                            if let Some(timer) = heartbeat_timer.as_mut() {
                                timer.tick().await;
                            }
                        }, if heartbeat_timer.is_some() => {
                            if let Some(payload) = heartbeat_payload.as_ref() {
                                if let Err(err) = writer.write_all(payload).await {
                                    emit(
                                        &app,
                                        NetEvent::error(
                                            TransportKind::TcpClient,
                                            session_id.clone(),
                                            EventAction::Error,
                                            format!("心跳发送失败: {err}"),
                                        ),
                                    );
                                    break;
                                }
                                emit(
                                    &app,
                                    NetEvent::info(
                                        TransportKind::TcpClient,
                                        session_id.clone(),
                                        EventAction::Sent,
                                        "心跳已发送",
                                    )
                                    .with_frame(frame_from_bytes(payload)),
                                );
                            }
                        }
                    }
                }
            }
            Err(err) => {
                error!("tcp客户端连接失败: {err}");
                emit(
                    &app,
                    NetEvent::error(
                        TransportKind::TcpClient,
                        session_id.clone(),
                        EventAction::Error,
                        format!("连接失败 {address}: {err}"),
                    ),
                );
            }
        }

        if !config.auto_reconnect {
            break;
        }

        emit(
            &app,
            NetEvent::info(
                TransportKind::TcpClient,
                session_id.clone(),
                EventAction::Disconnected,
                format!("{reconnect_delay_ms}ms 后重连"),
            ),
        );
        sleep(reconnect_delay).await;
    }

    cleanup_client(state, &session_id).await;
    emit(
        &app,
        NetEvent::info(
            TransportKind::TcpClient,
            session_id,
            EventAction::Closed,
            "客户端任务已结束",
        ),
    );
}

async fn cleanup_client(state: Arc<NetworkState>, session_id: &str) {
    let mut clients = state.tcp_clients.lock().await;
    clients.remove(session_id);
}
