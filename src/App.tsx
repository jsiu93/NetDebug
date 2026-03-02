/**
 * [INPUT]: 依赖连接面板/日志视图/输入区组件，依赖 Tauri 事件流与 Zustand 状态
 * [OUTPUT]: 对外提供 NetDebug 主界面，串联连接管理、发送与日志观测
 * [POS]: 前端应用编排层，负责页面布局与副作用初始化
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { useEffect } from "react";

import { ConnectionPanel } from "./components/ConnectionPanel";
import { InputArea } from "./components/InputArea";
import { LogView } from "./components/LogView";
import { netApi, listenNetEvents } from "./lib/tauri";
import { useNetStore } from "./store/useNetStore";

const REFRESH_EVENTS = new Set(["connected", "disconnected", "listening", "closed"]);

export default function App() {
  const setSessions = useNetStore((state) => state.setSessions);
  const pushEvent = useNetStore((state) => state.pushEvent);
  const toasts = useNetStore((state) => state.toasts);
  const dismissToast = useNetStore((state) => state.dismissToast);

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
    <main className="relative min-h-screen bg-grid px-4 py-4 text-foreground md:px-6 md:py-6">
      <div className="mx-auto grid max-w-[1480px] gap-4 xl:grid-cols-[400px_1fr]">
        <ConnectionPanel onRefresh={refreshSnapshot} />
        <section className="grid min-h-[760px] gap-4 grid-rows-[1fr_auto]">
          <LogView />
          <InputArea />
        </section>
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
