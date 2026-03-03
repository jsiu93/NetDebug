/**
 * [INPUT]: 依赖 Zustand 与 NetEvent/SessionSnapshot 类型
 * [OUTPUT]: 对外提供连接状态、日志流、显示模式与 Toast 的统一状态容器
 * [POS]: 前端状态真相源，协调 ConnectionPanel、InputArea、LogView 的数据流
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { create } from "zustand";

import type { DataMode, NetEvent, ProtocolMode, SessionSnapshot, TransportKind } from "../types/net";

export interface NetLog extends NetEvent {
  id: string;
}

export interface ToastMessage {
  id: string;
  level: "info" | "error";
  text: string;
}

interface NetStore {
  sessions: SessionSnapshot;
  logs: NetLog[];
  displayMode: DataMode;
  protocolMode: ProtocolMode;
  activeTransport: TransportKind;
  selectedSessionId: string;
  selectedPeerId: string;
  toasts: ToastMessage[];
  setSessions: (snapshot: SessionSnapshot) => void;
  pushEvent: (event: NetEvent) => void;
  setDisplayMode: (mode: DataMode) => void;
  setProtocolMode: (mode: ProtocolMode) => void;
  setActiveTarget: (
    transport: TransportKind,
    sessionId: string,
    peerId?: string
  ) => void;
  clearLogs: () => void;
  dismissToast: (id: string) => void;
}

const initialSessions: SessionSnapshot = {
  tcp_client_ids: [],
  tcp_servers: [],
  udp_peer_ids: []
};

const LOG_LIMIT = 12000;
const TOAST_LIMIT = 4;

function buildToast(event: NetEvent): ToastMessage | null {
  if (!event.message) {
    return null;
  }
  if (event.level === "error") {
    return {
      id: `toast-${event.ts_ms}-${Math.random().toString(16).slice(2, 8)}`,
      level: "error",
      text: event.message
    };
  }
  return null;
}

export const useNetStore = create<NetStore>((set) => ({
  sessions: initialSessions,
  logs: [],
  displayMode: "string",
  protocolMode: "none",
  activeTransport: "tcp_client",
  selectedSessionId: "",
  selectedPeerId: "",
  toasts: [],
  setSessions: (snapshot) =>
    set((state) => {
      const nextSessionId =
        state.selectedSessionId &&
        [
          ...snapshot.tcp_client_ids,
          ...snapshot.tcp_servers.map((item) => item.id),
          ...snapshot.udp_peer_ids
        ].includes(state.selectedSessionId)
          ? state.selectedSessionId
          : snapshot.tcp_client_ids[0] ??
            snapshot.tcp_servers[0]?.id ??
            snapshot.udp_peer_ids[0] ??
            "";

      const currentServer = snapshot.tcp_servers.find(
        (item) => item.id === nextSessionId
      );
      const nextPeerId =
        state.selectedPeerId && currentServer?.client_ids.includes(state.selectedPeerId)
          ? state.selectedPeerId
          : currentServer?.client_ids[0] ?? "";

      return {
        sessions: snapshot,
        selectedSessionId: nextSessionId,
        selectedPeerId: nextPeerId
      };
    }),
  pushEvent: (event) =>
    set((state) => {
      const log: NetLog = {
        ...event,
        id: `${event.ts_ms}-${Math.random().toString(16).slice(2, 9)}`
      };
      const nextLogs = [...state.logs, log];
      const trimmedLogs =
        nextLogs.length > LOG_LIMIT ? nextLogs.slice(nextLogs.length - LOG_LIMIT) : nextLogs;
      const maybeToast = buildToast(event);
      const nextToasts = maybeToast
        ? [...state.toasts, maybeToast].slice(-TOAST_LIMIT)
        : state.toasts;
      return {
        logs: trimmedLogs,
        toasts: nextToasts
      };
    }),
  setDisplayMode: (mode) => set({ displayMode: mode }),
  setProtocolMode: (mode) => set({ protocolMode: mode }),
  setActiveTarget: (transport, sessionId, peerId = "") =>
    set({
      activeTransport: transport,
      selectedSessionId: sessionId,
      selectedPeerId: peerId
    }),
  clearLogs: () => set({ logs: [] }),
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((item) => item.id !== id)
    }))
}));
