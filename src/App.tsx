/**
 * [INPUT]: 依赖连接面板/日志视图/输入区组件，依赖 Tauri 事件流与 Zustand 状态
 * [OUTPUT]: 对外提供 NetDebug 主界面，串联连接管理、发送与日志观测
 * [POS]: 前端应用编排层，负责页面布局与副作用初始化
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { useEffect, useMemo } from "react";

import { ConnectionPanel } from "./components/ConnectionPanel";
import { InputArea } from "./components/InputArea";
import { LogView } from "./components/LogView";
import { Card } from "./components/ui/card";
import { netApi, listenNetEvents } from "./lib/tauri";
import { useNetStore } from "./store/useNetStore";

const REFRESH_EVENTS = new Set(["connected", "disconnected", "listening", "closed"]);

export default function App() {
  const setSessions = useNetStore((state) => state.setSessions);
  const pushEvent = useNetStore((state) => state.pushEvent);
  const sessions = useNetStore((state) => state.sessions);
  const logs = useNetStore((state) => state.logs);
  const activeTransport = useNetStore((state) => state.activeTransport);
  const selectedSessionId = useNetStore((state) => state.selectedSessionId);
  const selectedPeerId = useNetStore((state) => state.selectedPeerId);
  const toasts = useNetStore((state) => state.toasts);
  const dismissToast = useNetStore((state) => state.dismissToast);

  const status = useMemo(() => {
    const tcpClients = sessions.tcp_client_ids.length;
    const tcpServers = sessions.tcp_servers.length;
    const udpPeers = sessions.udp_peer_ids.length;
    const total = tcpClients + tcpServers + udpPeers;
    const errorCount = logs.reduce(
      (count, log) => (log.level === "error" ? count + 1 : count),
      0
    );

    return {
      tcpClients,
      tcpServers,
      udpPeers,
      total,
      errorCount
    };
  }, [logs, sessions]);

  async function refreshSnapshot() {
    const snapshot = await netApi.getSessionSnapshot();
    setSessions(snapshot);
  }

  useEffect(() => {
    let isMounted = true;
    let unlisten: (() => void) | undefined;

    void refreshSnapshot();

    void listenNetEvents(async (event) => {
      if (!isMounted) {
        return;
      }
      pushEvent(event);
      if (REFRESH_EVENTS.has(event.action)) {
        await refreshSnapshot();
      }
    }).then((dispose) => {
      unlisten = dispose;
    });

    return () => {
      isMounted = false;
      unlisten?.();
    };
  }, [pushEvent]);

  return (
    <main className="relative h-screen overflow-hidden bg-grid px-4 py-4 text-foreground md:px-6 md:py-6">
      <div className="mx-auto flex h-full max-w-[1480px] flex-col gap-4">
        <Card className="grid gap-3 p-4 md:grid-cols-5">
          <StatusCell label="总会话" value={String(status.total)} />
          <StatusCell label="TCP Client" value={String(status.tcpClients)} />
          <StatusCell label="TCP Server" value={String(status.tcpServers)} />
          <StatusCell label="UDP Peer" value={String(status.udpPeers)} />
          <StatusCell
            label="错误日志"
            value={String(status.errorCount)}
            tone={status.errorCount > 0 ? "danger" : "normal"}
          />
          <div className="md:col-span-5 rounded-xl border border-border bg-background/50 px-3 py-2 text-xs text-foreground/65">
            当前目标: {activeTransport} / {selectedSessionId || "未选择"}
            {selectedPeerId ? ` / ${selectedPeerId}` : ""}
          </div>
        </Card>

        <div className="grid min-h-0 flex-1 gap-4 overflow-auto xl:grid-cols-[400px_minmax(0,1fr)] xl:overflow-hidden">
          <div className="min-h-0 xl:overflow-auto">
            <ConnectionPanel onRefresh={refreshSnapshot} />
          </div>
          <section className="grid min-h-0 gap-4 grid-rows-[minmax(0,1fr)_auto]">
            <LogView />
            <InputArea />
          </section>
        </div>
      </div>

      <div className="pointer-events-none fixed right-4 top-4 z-50 space-y-2">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={
              toast.level === "error"
                ? "pointer-events-auto w-80 rounded-xl border border-danger/70 bg-danger/20 p-3 text-sm"
                : "pointer-events-auto w-80 rounded-xl border border-success/70 bg-success/20 p-3 text-sm"
            }
          >
            <div className="flex items-start justify-between gap-2">
              <span>{toast.text}</span>
              <button
                className="text-xs text-foreground/70"
                onClick={() => dismissToast(toast.id)}
              >
                关闭
              </button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

interface StatusCellProps {
  label: string;
  value: string;
  tone?: "normal" | "danger";
}

function StatusCell({ label, value, tone = "normal" }: StatusCellProps) {
  return (
    <div className="rounded-xl border border-border bg-background/60 px-3 py-2">
      <div className="text-[11px] uppercase tracking-[0.2em] text-foreground/45">{label}</div>
      <div className={tone === "danger" ? "mt-1 text-lg font-semibold text-danger" : "mt-1 text-lg font-semibold text-foreground/92"}>
        {value}
      </div>
    </div>
  );
}
