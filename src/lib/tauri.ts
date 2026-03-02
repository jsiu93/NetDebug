/**
 * [INPUT]: 依赖 @tauri-apps/api 的 invoke 与 listen 能力
 * [OUTPUT]: 对外提供类型化命令调用和网络事件订阅封装
 * [POS]: 前端与 Rust 后端的 IPC 适配层，隔离命令名与参数细节
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";

import type {
  NetEvent,
  SessionSnapshot,
  TcpClientConfig,
  TcpServerConfig,
  UdpPeerConfig,
  PayloadInput
} from "@/types/net";

const EVENT_NAME = "net://event";

export const netApi = {
  createTcpClient: (config: TcpClientConfig) =>
    invoke<string>("create_tcp_client", { config }),
  sendTcpClient: (sessionId: string, payload: PayloadInput) =>
    invoke<void>("send_tcp_client", {
      request: { session_id: sessionId, payload }
    }),
  closeTcpClient: (sessionId: string) =>
    invoke<void>("close_tcp_client", { request: { session_id: sessionId } }),
  startTcpServer: (config: TcpServerConfig) =>
    invoke<string>("start_tcp_server", { config }),
  sendTcpServerClient: (
    serverId: string,
    clientId: string,
    payload: PayloadInput
  ) =>
    invoke<void>("send_tcp_server_client", {
      request: { server_id: serverId, client_id: clientId, payload }
    }),
  stopTcpServer: (serverId: string) =>
    invoke<void>("stop_tcp_server", { request: { server_id: serverId } }),
  createUdpPeer: (config: UdpPeerConfig) =>
    invoke<string>("create_udp_peer", { config }),
  sendUdp: (
    peerId: string,
    targetHost: string,
    targetPort: number,
    payload: PayloadInput
  ) =>
    invoke<void>("send_udp", {
      request: {
        peer_id: peerId,
        target_host: targetHost,
        target_port: targetPort,
        payload
      }
    }),
  closeUdpPeer: (peerId: string) =>
    invoke<void>("close_udp_peer", { request: { peer_id: peerId } }),
  getSessionSnapshot: () => invoke<SessionSnapshot>("get_session_snapshot")
};

export async function listenNetEvents(
  onEvent: (event: NetEvent) => void
): Promise<UnlistenFn> {
  return listen<NetEvent>(EVENT_NAME, ({ payload }) => onEvent(payload));
}
