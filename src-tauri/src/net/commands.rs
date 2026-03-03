/**
 * [INPUT]: 依赖 Tauri command 调用上下文，依赖 tcp/udp 运行器与统一状态容器
 * [OUTPUT]: 对外暴露网络命令入口，返回类型化结果供前端消费
 * [POS]: net 模块的命令适配层，隔离 IPC 协议与运行时实现细节
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
use std::sync::Arc;

use tauri::{AppHandle, State};
use tracing::error;

use crate::net::{
    emit,
    state::NetworkState,
    tcp_client,
    tcp_server,
    types::{
        EventAction, NetEvent, PeerIdRequest, ServerIdRequest, SessionIdRequest, SessionSnapshot,
        TcpClientConfig, TcpClientSendRequest, TcpServerConfig, TcpServerSendRequest,
        TransportKind, UdpPeerConfig, UdpSendRequest,
    },
    udp_peer,
};

type CommandResult<T> = Result<T, String>;

#[tauri::command]
pub async fn create_tcp_client(
    app: AppHandle,
    state: State<'_, Arc<NetworkState>>,
    config: TcpClientConfig,
) -> CommandResult<String> {
    tcp_client::create_client(app.clone(), state.inner().clone(), config)
        .await
        .map_err(|err| handle_error(&app, TransportKind::TcpClient, "tcp_client", err))
}

#[tauri::command]
pub async fn send_tcp_client(
    app: AppHandle,
    state: State<'_, Arc<NetworkState>>,
    request: TcpClientSendRequest,
) -> CommandResult<()> {
    let session_id = request.session_id.clone();
    tcp_client::send_client_data(state.inner().clone(), &request.session_id, request.payload)
        .await
        .map_err(|err| handle_error(&app, TransportKind::TcpClient, &session_id, err))
}

#[tauri::command]
pub async fn close_tcp_client(
    app: AppHandle,
    state: State<'_, Arc<NetworkState>>,
    request: SessionIdRequest,
) -> CommandResult<()> {
    tcp_client::close_client(state.inner().clone(), &request.session_id)
        .await
        .map_err(|err| handle_error(&app, TransportKind::TcpClient, &request.session_id, err))
}

#[tauri::command]
pub async fn start_tcp_server(
    app: AppHandle,
    state: State<'_, Arc<NetworkState>>,
    config: TcpServerConfig,
) -> CommandResult<String> {
    tcp_server::start_server(app.clone(), state.inner().clone(), config)
        .await
        .map_err(|err| handle_error(&app, TransportKind::TcpServer, "tcp_server", err))
}

#[tauri::command]
pub async fn send_tcp_server_client(
    app: AppHandle,
    state: State<'_, Arc<NetworkState>>,
    request: TcpServerSendRequest,
) -> CommandResult<()> {
    let server_id = request.server_id.clone();
    tcp_server::send_server_client_data(
        state.inner().clone(),
        &request.server_id,
        &request.client_id,
        request.payload,
    )
    .await
    .map_err(|err| handle_error(&app, TransportKind::TcpServer, &server_id, err))
}

#[tauri::command]
pub async fn stop_tcp_server(
    app: AppHandle,
    state: State<'_, Arc<NetworkState>>,
    request: ServerIdRequest,
) -> CommandResult<()> {
    tcp_server::stop_server(state.inner().clone(), &request.server_id)
        .await
        .map_err(|err| handle_error(&app, TransportKind::TcpServer, &request.server_id, err))
}

#[tauri::command]
pub async fn create_udp_peer(
    app: AppHandle,
    state: State<'_, Arc<NetworkState>>,
    config: UdpPeerConfig,
) -> CommandResult<String> {
    udp_peer::create_peer(app.clone(), state.inner().clone(), config)
        .await
        .map_err(|err| handle_error(&app, TransportKind::Udp, "udp_peer", err))
}

#[tauri::command]
pub async fn send_udp(
    app: AppHandle,
    state: State<'_, Arc<NetworkState>>,
    request: UdpSendRequest,
) -> CommandResult<()> {
    let peer_id = request.peer_id.clone();
    udp_peer::send_udp_data(
        &app,
        state.inner().clone(),
        &request.peer_id,
        &request.target_host,
        request.target_port,
        request.payload,
    )
    .await
    .map_err(|err| handle_error(&app, TransportKind::Udp, &peer_id, err))
}

#[tauri::command]
pub async fn close_udp_peer(
    app: AppHandle,
    state: State<'_, Arc<NetworkState>>,
    request: PeerIdRequest,
) -> CommandResult<()> {
    udp_peer::close_udp_peer(state.inner().clone(), &request.peer_id)
        .await
        .map_err(|err| handle_error(&app, TransportKind::Udp, &request.peer_id, err))
}

#[tauri::command]
pub async fn get_session_snapshot(state: State<'_, Arc<NetworkState>>) -> CommandResult<SessionSnapshot> {
    Ok(state.inner().session_snapshot().await)
}

fn handle_error(
    app: &AppHandle,
    transport: TransportKind,
    session_id: &str,
    err: anyhow::Error,
) -> String {
    let text = err.to_string();
    error!("命令执行失败: {text}");
    emit(
        app,
        NetEvent::error(transport, session_id.to_string(), EventAction::Error, text.clone()),
    );
    text
}
