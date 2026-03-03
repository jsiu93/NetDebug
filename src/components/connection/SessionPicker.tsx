/**
 * [INPUT]: 依赖 SessionSnapshot 与当前选中态，依赖 onSelectTarget 执行会话切换
 * [OUTPUT]: 对外提供协议页签与会话选择面板
 * [POS]: connection 子模块的导航层，降低多协议并行时的认知负担
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import type { SessionSnapshot, TransportKind } from "../../types/net";
import { Card } from "../ui/card";

type PrimaryTransport = Exclude<TransportKind, "system">;

interface SessionPickerProps {
  sessions: SessionSnapshot;
  activeTransport: PrimaryTransport;
  selectedSessionId: string;
  selectedPeerId: string;
  onTransportChange: (transport: PrimaryTransport) => void;
  onSelectTarget: (
    transport: PrimaryTransport,
    sessionId: string,
    peerId?: string
  ) => void;
}

const TRANSPORT_META: {
  transport: PrimaryTransport;
  label: string;
}[] = [
  { transport: "tcp_client", label: "TCP Client" },
  { transport: "tcp_server", label: "TCP Server" },
  { transport: "udp", label: "UDP Peer" }
];

export function SessionPicker({
  sessions,
  activeTransport,
  selectedSessionId,
  selectedPeerId,
  onTransportChange,
  onSelectTarget
}: SessionPickerProps) {
  const countMap = {
    tcp_client: sessions.tcp_client_ids.length,
    tcp_server: sessions.tcp_servers.length,
    udp: sessions.udp_peer_ids.length
  };

  const activeServer = sessions.tcp_servers.find((item) => item.id === selectedSessionId);
  const transportSessions =
    activeTransport === "tcp_client"
      ? sessions.tcp_client_ids
      : activeTransport === "tcp_server"
        ? sessions.tcp_servers.map((item) => item.id)
        : sessions.udp_peer_ids;

  return (
    <Card className="space-y-4 p-4">
      <div className="space-y-2">
        <div className="text-xs uppercase tracking-[0.2em] text-foreground/45">Transport</div>
        <div className="grid grid-cols-3 gap-2">
          {TRANSPORT_META.map((item) => {
            const active = item.transport === activeTransport;
            return (
              <button
                key={item.transport}
                onClick={() => onTransportChange(item.transport)}
                className={
                  active
                    ? "rounded-xl border border-primary/70 bg-primary/20 px-2 py-2 text-left"
                    : "rounded-xl border border-border bg-background/60 px-2 py-2 text-left hover:border-primary/40"
                }
              >
                <div className="text-xs font-semibold text-foreground/90">{item.label}</div>
                <div className="mt-1 text-[11px] text-foreground/55">{countMap[item.transport]} 会话</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs uppercase tracking-[0.2em] text-foreground/45">Session</div>
        {transportSessions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-3 py-2 text-xs text-foreground/45">
            当前协议暂无会话
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {transportSessions.map((sessionId) => (
              <button
                key={sessionId}
                onClick={() => {
                  if (activeTransport === "tcp_server") {
                    const server = sessions.tcp_servers.find((item) => item.id === sessionId);
                    onSelectTarget(activeTransport, sessionId, server?.client_ids[0] ?? "");
                    return;
                  }
                  onSelectTarget(activeTransport, sessionId, "");
                }}
                className={
                  sessionId === selectedSessionId
                    ? "rounded-md bg-primary px-2 py-1 text-xs font-semibold text-black"
                    : "rounded-md border border-border px-2 py-1 text-xs text-foreground/70"
                }
              >
                {sessionId}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTransport === "tcp_server" && activeServer ? (
        <div className="space-y-2">
          <div className="text-xs uppercase tracking-[0.2em] text-foreground/45">Client</div>
          {activeServer.client_ids.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border px-3 py-2 text-xs text-foreground/45">
              当前服务端暂无客户端
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {activeServer.client_ids.map((clientId) => (
                <button
                  key={clientId}
                  onClick={() => onSelectTarget("tcp_server", activeServer.id, clientId)}
                  className={
                    clientId === selectedPeerId
                      ? "rounded-md bg-primary px-2 py-1 text-xs font-semibold text-black"
                      : "rounded-md border border-border px-2 py-1 text-xs text-foreground/70"
                  }
                >
                  {clientId}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}
