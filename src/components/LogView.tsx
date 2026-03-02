/**
 * [INPUT]: 依赖全局日志流与展示模式，依赖 react-virtual 处理高频渲染
 * [OUTPUT]: 对外提供虚拟列表日志视图，支持 HEX/String 实时切换查看
 * [POS]: 观测域核心组件，承担运行态审计与调试回放
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { useMemo, useRef } from "react";

import { useVirtualizer } from "@tanstack/react-virtual";

import { useNetStore } from "../store/useNetStore";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

function formatTs(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString("zh-CN", { hour12: false });
}

export function LogView() {
  const logs = useNetStore((state) => state.logs);
  const mode = useNetStore((state) => state.displayMode);
  const clearLogs = useNetStore((state) => state.clearLogs);

  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: logs.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 88,
    overscan: 8
  });

  const items = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();

  const summary = useMemo(() => {
    const errors = logs.filter((item) => item.level === "error").length;
    return { total: logs.length, errors };
  }, [logs]);

  return (
    <Card className="flex h-full min-h-[360px] flex-col p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-foreground/90">Log View</h2>
          <p className="text-xs text-foreground/55">
            共 {summary.total} 条，错误 {summary.errors} 条
          </p>
        </div>
        <Button variant="outline" onClick={clearLogs}>
          清空日志
        </Button>
      </div>

      <div
        ref={parentRef}
        className="relative h-full overflow-auto rounded-xl border border-border bg-background/50"
      >
        <div style={{ height: `${totalSize}px`, position: "relative" }}>
          {items.map((item) => {
            const log = logs[item.index];
            const frameText =
              mode === "hex" ? log.frame?.hex ?? "" : log.frame?.text ?? "";
            return (
              <div
                key={item.key}
                data-index={item.index}
                ref={virtualizer.measureElement}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  transform: `translateY(${item.start}px)`
                }}
                className="border-b border-border/70 px-3 py-2"
              >
                <div className="flex items-center gap-2 text-xs text-foreground/60">
                  <span>{formatTs(log.ts_ms)}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-foreground/80">
                    {log.transport}
                  </span>
                  <span>{log.action}</span>
                  <span className={log.level === "error" ? "text-danger" : "text-success"}>
                    {log.level}
                  </span>
                </div>
                <div className="mt-1 text-xs text-foreground/70">
                  {log.session_id}
                  {log.peer_id ? ` -> ${log.peer_id}` : ""}
                </div>
                {log.message ? (
                  <div className="mt-1 text-sm text-foreground/90">{log.message}</div>
                ) : null}
                {frameText ? (
                  <pre className="mt-1 overflow-x-auto rounded-md bg-black/35 p-2 text-xs text-foreground/80">
                    {frameText}
                  </pre>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
