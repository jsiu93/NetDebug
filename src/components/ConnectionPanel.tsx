/**
 * [INPUT]: 依赖连接子组件与全局会话状态，依赖 onRefresh 同步后端快照
 * [OUTPUT]: 对外提供连接域编排组件，统一协议切换、会话选择与配置入口
 * [POS]: components 的连接域门面层，协调 SessionPicker 与 TransportConfigPanel
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { useNetStore } from "../store/useNetStore";
import type { SessionSnapshot, TransportKind } from "../types/net";
import { SessionPicker } from "./connection/SessionPicker";
import { TransportConfigPanel } from "./connection/TransportConfigPanel";

interface ConnectionPanelProps {
  onRefresh: () => Promise<void>;
}

type PrimaryTransport = Exclude<TransportKind, "system">;

interface TargetSelection {
  sessionId: string;
  peerId: string;
}

function pickTransportTarget(
  transport: PrimaryTransport,
  sessions: SessionSnapshot
): TargetSelection {
  if (transport === "tcp_client") {
    return {
      sessionId: sessions.tcp_client_ids[0] ?? "",
      peerId: ""
    };
  }

  if (transport === "tcp_server") {
    const server = sessions.tcp_servers[0];
    return {
      sessionId: server?.id ?? "",
      peerId: server?.client_ids[0] ?? ""
    };
  }

  return {
    sessionId: sessions.udp_peer_ids[0] ?? "",
    peerId: ""
  };
}

export function ConnectionPanel({ onRefresh }: ConnectionPanelProps) {
  const sessions = useNetStore((state) => state.sessions);
  const activeTransport = useNetStore((state) => state.activeTransport);
  const selectedSessionId = useNetStore((state) => state.selectedSessionId);
  const selectedPeerId = useNetStore((state) => state.selectedPeerId);
  const setActiveTarget = useNetStore((state) => state.setActiveTarget);
  const primaryTransport: PrimaryTransport =
    activeTransport === "system" ? "tcp_client" : activeTransport;

  function handleTransportChange(transport: PrimaryTransport) {
    if (transport === primaryTransport) {
      return;
    }
    const target = pickTransportTarget(transport, sessions);
    setActiveTarget(transport, target.sessionId, target.peerId);
  }

  return (
    <div className="space-y-4">
      <SessionPicker
        sessions={sessions}
        activeTransport={primaryTransport}
        selectedSessionId={selectedSessionId}
        selectedPeerId={selectedPeerId}
        onTransportChange={handleTransportChange}
        onSelectTarget={setActiveTarget}
      />

      <TransportConfigPanel
        activeTransport={primaryTransport}
        selectedSessionId={selectedSessionId}
        onRefresh={onRefresh}
      />
    </div>
  );
}
