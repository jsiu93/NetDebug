/**
 * [INPUT]: 依赖全局日志流与展示模式，依赖 react-virtual 处理高频渲染
 * [OUTPUT]: 对外提供虚拟列表日志视图，支持 HEX/String 实时切换查看
 * [POS]: 观测域核心组件，承担运行态审计与调试回放
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { useMemo, useRef, useState } from "react";

import { useVirtualizer } from "@tanstack/react-virtual";

import { parseIec104 } from "../lib/iec104";
import type { Iec104Apdu } from "../lib/iec104";
import type { ProtocolMode } from "../types/net";
import { useNetStore } from "../store/useNetStore";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

const PROTOCOL_OPTIONS: { value: ProtocolMode; label: string }[] = [
  { value: "none", label: "无协议" },
  { value: "iec104", label: "IEC104" }
];

/** 单条 APDU 解析结果渲染 */
function ApduBlock({ apdu }: { apdu: Iec104Apdu }) {
  return (
    <div className="mb-1.5 last:mb-0">
      <div className="flex items-center gap-2">
        <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
          {apdu.frameType}帧
        </span>
        <span className="text-[11px] text-foreground/55">长度 {apdu.length}</span>
        {apdu.uType ? (
          <span className="text-[11px] font-medium text-warning">{apdu.uType}</span>
        ) : null}
        {apdu.ssn !== undefined ? (
          <span className="text-[11px] text-foreground/55">SSN={apdu.ssn}</span>
        ) : null}
        {apdu.rsn !== undefined ? (
          <span className="text-[11px] text-foreground/55">RSN={apdu.rsn}</span>
        ) : null}
      </div>
      {apdu.asdu ? (
        <div className="mt-1 ml-3 space-y-0.5 text-[11px] text-foreground/65">
          <div>类型: <span className="text-foreground/80">{apdu.asdu.typeName}</span></div>
          <div>
            传输原因: <span className="text-foreground/80">{apdu.asdu.cotName}</span>
            {apdu.asdu.test ? <span className="ml-1 text-warning">[测试]</span> : null}
            {apdu.asdu.pn ? <span className="ml-1 text-danger">[否定]</span> : null}
          </div>
          <div>
            SQ={apdu.asdu.sq ? 1 : 0} 对象数={apdu.asdu.objCount}
            {" "}源发站={apdu.asdu.originatorAddr} 公共地址={apdu.asdu.commonAddr}
          </div>
          {apdu.asdu.ioaList.length > 0 ? (
            <div>IOA: {apdu.asdu.ioaList.join(", ")}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** 可折叠协议解析面板 */
function Iec104Panel({ hex }: { hex: string }) {
  const [open, setOpen] = useState(false);
  const result = useMemo(() => (open ? parseIec104(hex) : null), [hex, open]);

  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="text-[11px] text-primary/70 hover:text-primary transition-colors"
      >
        {open ? "▼" : "▶"} IEC104 解析
      </button>
      {open && result ? (
        <div className="mt-1 rounded-md bg-black/25 p-2">
          {result.ok ? (
            result.apdus.map((apdu, i) => <ApduBlock key={i} apdu={apdu} />)
          ) : (
            <span className="text-[11px] text-foreground/40">非 IEC104 报文 — {result.error}</span>
          )}
        </div>
      ) : null}
    </div>
  );
}

function formatTs(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString("zh-CN", { hour12: false });
}

export function LogView() {
  const logs = useNetStore((state) => state.logs);
  const mode = useNetStore((state) => state.displayMode);
  const clearLogs = useNetStore((state) => state.clearLogs);
  const protocolMode = useNetStore((state) => state.protocolMode);
  const setProtocolMode = useNetStore((state) => state.setProtocolMode);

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
        <div className="flex items-center gap-2">
          <select
            value={protocolMode}
            onChange={(e) => setProtocolMode(e.target.value as ProtocolMode)}
            className="rounded-lg border border-border bg-background/50 px-2 py-1 text-xs text-foreground/80 outline-none"
          >
            {PROTOCOL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <Button variant="outline" onClick={clearLogs}>
            清空日志
          </Button>
        </div>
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
                {protocolMode === "iec104" && log.frame?.hex ? (
                  <Iec104Panel hex={log.frame.hex} />
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
