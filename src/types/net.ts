/**
 * [INPUT]: 依赖 Tauri 命令参数与事件载荷需求
 * [OUTPUT]: 对外提供前后端通信的类型契约
 * [POS]: 前端类型中心，保证 IPC 调用与事件消费的一致性
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
export type DataMode = "string" | "hex";
export type TransportKind = "system" | "tcp_client" | "tcp_server" | "udp";
export type EventAction =
  | "listening"
  | "connected"
  | "disconnected"
  | "received"
  | "sent"
  | "closed"
  | "error";
export type LogLevel = "info" | "error";
export type ProtocolMode = "none" | "iec104";

export interface PayloadInput {
  mode: DataMode;
  content: string;
}

export interface HeartbeatConfig {
  interval_ms: number;
  payload: PayloadInput;
}

export interface TcpClientConfig {
  host: string;
  port: number;
  auto_reconnect: boolean;
  reconnect_delay_ms: number;
  heartbeat: HeartbeatConfig | null;
}

export interface TcpServerConfig {
  bind_host: string;
  bind_port: number;
}

export interface UdpPeerConfig {
  bind_host: string;
  bind_port: number;
  broadcast: boolean;
}

export interface FrameData {
  hex: string;
  text: string;
}

export interface NetEvent {
  level: LogLevel;
  transport: TransportKind;
  session_id: string;
  peer_id: string | null;
  action: EventAction;
  message: string | null;
  frame: FrameData | null;
  ts_ms: number;
}

export interface TcpServerSnapshot {
  id: string;
  client_ids: string[];
}

export interface SessionSnapshot {
  tcp_client_ids: string[];
  tcp_servers: TcpServerSnapshot[];
  udp_peer_ids: string[];
}
