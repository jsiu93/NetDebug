/**
 * [INPUT]: 依赖 serde 序列化框架，依赖 net::now_ms 生成统一时间戳
 * [OUTPUT]: 对外提供网络配置体、事件体与会话快照契约
 * [POS]: net 模块的数据契约中心，被命令层与前端事件消费层共同依赖
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
use serde::{Deserialize, Serialize};

use crate::net::now_ms;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum DataMode {
    String,
    Hex,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PayloadInput {
    pub mode: DataMode,
    pub content: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct FrameData {
    pub hex: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HeartbeatConfig {
    pub interval_ms: u64,
    pub payload: PayloadInput,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TcpClientConfig {
    pub host: String,
    pub port: u16,
    pub auto_reconnect: bool,
    pub reconnect_delay_ms: u64,
    pub heartbeat: Option<HeartbeatConfig>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TcpServerConfig {
    pub bind_host: String,
    pub bind_port: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UdpPeerConfig {
    pub bind_host: String,
    pub bind_port: u16,
    pub broadcast: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TcpClientSendRequest {
    pub session_id: String,
    pub payload: PayloadInput,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TcpServerSendRequest {
    pub server_id: String,
    pub client_id: String,
    pub payload: PayloadInput,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UdpSendRequest {
    pub peer_id: String,
    pub target_host: String,
    pub target_port: u16,
    pub payload: PayloadInput,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SessionIdRequest {
    pub session_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerIdRequest {
    pub server_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeerIdRequest {
    pub peer_id: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum LogLevel {
    Info,
    Error,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum TransportKind {
    System,
    TcpClient,
    TcpServer,
    Udp,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EventAction {
    Listening,
    Connected,
    Disconnected,
    Received,
    Sent,
    Closed,
    Error,
}

#[derive(Debug, Clone, Serialize)]
pub struct NetEvent {
    pub level: LogLevel,
    pub transport: TransportKind,
    pub session_id: String,
    pub peer_id: Option<String>,
    pub action: EventAction,
    pub message: Option<String>,
    pub frame: Option<FrameData>,
    pub ts_ms: u64,
}

impl NetEvent {
    pub fn info_system(session_id: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            level: LogLevel::Info,
            transport: TransportKind::System,
            session_id: session_id.into(),
            peer_id: None,
            action: EventAction::Connected,
            message: Some(message.into()),
            frame: None,
            ts_ms: now_ms(),
        }
    }

    pub fn info(
        transport: TransportKind,
        session_id: impl Into<String>,
        action: EventAction,
        message: impl Into<String>,
    ) -> Self {
        Self {
            level: LogLevel::Info,
            transport,
            session_id: session_id.into(),
            peer_id: None,
            action,
            message: Some(message.into()),
            frame: None,
            ts_ms: now_ms(),
        }
    }

    pub fn error(
        transport: TransportKind,
        session_id: impl Into<String>,
        action: EventAction,
        message: impl Into<String>,
    ) -> Self {
        Self {
            level: LogLevel::Error,
            transport,
            session_id: session_id.into(),
            peer_id: None,
            action,
            message: Some(message.into()),
            frame: None,
            ts_ms: now_ms(),
        }
    }

    pub fn with_peer(mut self, peer_id: impl Into<String>) -> Self {
        self.peer_id = Some(peer_id.into());
        self
    }

    pub fn with_frame(mut self, frame: FrameData) -> Self {
        self.frame = Some(frame);
        self
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct TcpServerSnapshot {
    pub id: String,
    pub client_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SessionSnapshot {
    pub tcp_client_ids: Vec<String>,
    pub tcp_servers: Vec<TcpServerSnapshot>,
    pub udp_peer_ids: Vec<String>,
}
