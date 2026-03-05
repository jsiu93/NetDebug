/**
 * [INPUT]: 依赖全局日志流与展示模式，依赖 react-virtual 处理高频渲染
 * [OUTPUT]: 对外提供可筛选的虚拟列表日志视图，并提供协议解析详情抽屉
 * [POS]: 观测域核心组件，承担运行态审计与调试回放
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { useEffect, useMemo, useRef, useState } from "react";

import { useVirtualizer } from "@tanstack/react-virtual";

import { parseIec104 } from "../lib/iec104";
import type { Iec104Apdu } from "../lib/iec104";
import { useNetStore } from "../store/useNetStore";
import type {
  EventAction,
  LogLevel,
  NetEvent,
  ProtocolMode,
  TransportKind
} from "../types/net";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

const PROTOCOL_OPTIONS: { value: ProtocolMode; label: string }[] = [
  { value: "none", label: "无协议" },
  { value: "iec104", label: "IEC104" }
];

const TRANSPORT_OPTIONS: { value: TransportKind | "all"; label: string }[] = [
  { value: "all", label: "全部通道" },
  { value: "tcp_client", label: "TCP Client" },
  { value: "tcp_server", label: "TCP Server" },
  { value: "udp", label: "UDP" },
  { value: "system", label: "System" }
];

const ACTION_OPTIONS: { value: EventAction | "all"; label: string }[] = [
  { value: "all", label: "全部动作" },
  { value: "listening", label: "listening" },
  { value: "connected", label: "connected" },
  { value: "disconnected", label: "disconnected" },
  { value: "received", label: "received" },
  { value: "sent", label: "sent" },
  { value: "closed", label: "closed" },
  { value: "error", label: "error" }
];

const LEVEL_OPTIONS: { value: LogLevel | "all"; label: string }[] = [
  { value: "all", label: "全部级别" },
  { value: "info", label: "info" },
  { value: "error", label: "error" }
];

function formatTs(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString("zh-CN", { hour12: false });
}

function levelClass(level: LogLevel): string {
  return level === "error" ? "text-danger" : "text-success";
}

function formatQualityFlags(raw: number): string {
  const flags: string[] = [];
  if (raw & 0x01) flags.push("OV");
  if (raw & 0x10) flags.push("BL");
  if (raw & 0x20) flags.push("SB");
  if (raw & 0x40) flags.push("NT");
  if (raw & 0x80) flags.push("IV");
  return flags.length > 0 ? flags.join("|") : "OK";
}

function formatBcrFlags(raw: number): string {
  const flags: string[] = [];
  if (raw & 0x20) flags.push("CY");
  if (raw & 0x40) flags.push("CA");
  if (raw & 0x80) flags.push("IV");
  return flags.length > 0 ? flags.join("|") : "OK";
}

/** 单条 APDU 解析结果渲染 */
function ApduBlock({ apdu }: { apdu: Iec104Apdu }) {
  return (
    <div className="mb-1.5 last:mb-0">
      <div className="flex items-center gap-2">
        <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
          {apdu.frameType}帧
        </span>
        <span className="text-[11px] text-foreground/55">长度 {apdu.length}</span>
        {apdu.uType ? <span className="text-[11px] font-medium text-primary">{apdu.uType}</span> : null}
        {apdu.ssn !== undefined ? <span className="text-[11px] text-foreground/55">SSN={apdu.ssn}</span> : null}
        {apdu.rsn !== undefined ? <span className="text-[11px] text-foreground/55">RSN={apdu.rsn}</span> : null}
      </div>
      {apdu.asdu ? (
        <div className="mt-1 ml-3 space-y-0.5 text-[11px] text-foreground/65">
          <div>
            类型: <span className="text-foreground/80">{apdu.asdu.typeName}</span>
          </div>
          <div>
            传输原因: <span className="text-foreground/80">{apdu.asdu.cotName}</span>
            {apdu.asdu.test ? <span className="ml-1 text-primary">[测试]</span> : null}
            {apdu.asdu.pn ? <span className="ml-1 text-danger">[否定]</span> : null}
          </div>
          <div>
            SQ={apdu.asdu.sq ? 1 : 0} 对象数={apdu.asdu.objCount} 源发站={apdu.asdu.originatorAddr} 公共地址=
            {apdu.asdu.commonAddr}
          </div>
          {apdu.asdu.ioaList.length > 0 ? <div>IOA: {apdu.asdu.ioaList.join(", ")}</div> : null}
          {apdu.asdu.measuredValues && apdu.asdu.measuredValues.length > 0 ? (
            <div className="mt-1 rounded border border-border/70 bg-black/20 p-2">
              <div className="mb-1 text-[11px] text-foreground/55">
                测量值({apdu.asdu.measuredValues.length}):
              </div>
              <div className="max-h-48 overflow-auto space-y-0.5">
                {apdu.asdu.measuredValues.map((item) => (
                  <div key={item.ioa} className="text-[11px] text-foreground/75">
                    IOA={item.ioa} 值={item.value.toFixed(6)}
                    {item.rawValue !== undefined ? ` (raw=${item.rawValue})` : ""}
                    {" "}QDS={formatQualityFlags(item.quality.raw)}
                    {item.timeTag ? ` 时标=${item.timeTag.text}${item.timeTag.invalid ? " [IV]" : ""}` : ""}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {apdu.asdu.integratedTotals && apdu.asdu.integratedTotals.length > 0 ? (
            <div className="mt-1 rounded border border-border/70 bg-black/20 p-2">
              <div className="mb-1 text-[11px] text-foreground/55">
                累计量({apdu.asdu.integratedTotals.length}):
              </div>
              <div className="max-h-48 overflow-auto space-y-0.5">
                {apdu.asdu.integratedTotals.map((item, index) => (
                  <div key={`${item.ioa}-${index}`} className="text-[11px] text-foreground/75">
                    IOA={item.ioa} 值={item.bcr.value} SQ={item.bcr.sequenceNumber}
                    {" "}BCR={formatBcrFlags(item.bcr.rawFlags)}
                    {item.timeTag ? ` 时标=${item.timeTag.text}${item.timeTag.invalid ? " [IV]" : ""}` : ""}
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

interface Iec104DrawerProps {
  log: NetEvent & { id: string };
  onClose: () => void;
}

/** IEC104 解析详情抽屉，避免虚拟列表行高频繁变化 */
function Iec104Drawer({ log, onClose }: Iec104DrawerProps) {
  const result = useMemo(() => parseIec104(log.frame?.hex ?? ""), [log.frame?.hex]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-sm">
      <div className="h-full w-full max-w-xl border-l border-border bg-card/95 p-4 shadow-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">IEC104 解析详情</div>
            <div className="mt-1 text-xs text-foreground/60">
              {log.transport} / {log.action} / {formatTs(log.ts_ms)}
            </div>
            <div className="mt-1 text-xs text-foreground/60">{log.session_id}</div>
          </div>
          <Button variant="outline" onClick={onClose}>
            关闭
          </Button>
        </div>

        <div className="mb-3 rounded-lg border border-border bg-background/50 p-2">
          <div className="mb-1 text-[11px] uppercase tracking-[0.16em] text-foreground/45">Raw Hex</div>
          <pre className="max-h-32 overflow-auto rounded-md bg-black/35 p-2 text-xs text-foreground/85">
            {log.frame?.hex ?? ""}
          </pre>
        </div>

        <div className="max-h-[calc(100vh-240px)] overflow-auto rounded-lg border border-border bg-background/50 p-3">
          {result.ok ? (
            result.apdus.map((apdu, idx) => <ApduBlock key={idx} apdu={apdu} />)
          ) : (
            <div className="text-xs text-foreground/60">解析失败: {result.error}</div>
          )}
        </div>
      </div>
    </div>
  );
}

export function LogView() {
  const logs = useNetStore((state) => state.logs);
  const mode = useNetStore((state) => state.displayMode);
  const clearLogs = useNetStore((state) => state.clearLogs);
  const protocolMode = useNetStore((state) => state.protocolMode);
  const setProtocolMode = useNetStore((state) => state.setProtocolMode);

  const [transportFilter, setTransportFilter] = useState<TransportKind | "all">("all");
  const [actionFilter, setActionFilter] = useState<EventAction | "all">("all");
  const [levelFilter, setLevelFilter] = useState<LogLevel | "all">("all");
  const [sessionFilter, setSessionFilter] = useState<string>("all");
  const [detailLogId, setDetailLogId] = useState("");

  const parentRef = useRef<HTMLDivElement>(null);

  const sessionOptions = useMemo(() => {
    const distinct = new Set(logs.map((item) => item.session_id));
    return ["all", ...Array.from(distinct)];
  }, [logs]);

  const filteredLogs = useMemo(
    () =>
      logs.filter((item) => {
        if (transportFilter !== "all" && item.transport !== transportFilter) {
          return false;
        }
        if (actionFilter !== "all" && item.action !== actionFilter) {
          return false;
        }
        if (levelFilter !== "all" && item.level !== levelFilter) {
          return false;
        }
        if (sessionFilter !== "all" && item.session_id !== sessionFilter) {
          return false;
        }
        return true;
      }),
    [actionFilter, levelFilter, logs, sessionFilter, transportFilter]
  );

  useEffect(() => {
    if (!detailLogId) {
      return;
    }
    const exists = logs.some((item) => item.id === detailLogId);
    if (!exists) {
      setDetailLogId("");
    }
  }, [detailLogId, logs]);

  const detailLog = useMemo(
    () => logs.find((item) => item.id === detailLogId) ?? null,
    [detailLogId, logs]
  );

  const virtualizer = useVirtualizer({
    count: filteredLogs.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 92,
    overscan: 10
  });

  const items = virtualizer.getVirtualItems();
  const totalSize = virtualizer.getTotalSize();

  const summary = useMemo(() => {
    const errors = logs.filter((item) => item.level === "error").length;
    return {
      total: logs.length,
      filtered: filteredLogs.length,
      errors
    };
  }, [filteredLogs.length, logs]);

  return (
    <>
      <Card className="flex h-full min-h-[360px] flex-col p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground/90">Log View</h2>
            <p className="text-xs text-foreground/55">
              当前 {summary.filtered} 条 / 总计 {summary.total} 条 / 错误 {summary.errors} 条
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={protocolMode}
              onChange={(event) => setProtocolMode(event.target.value as ProtocolMode)}
              className="rounded-lg border border-border bg-background/50 px-2 py-1 text-xs text-foreground/80 outline-none"
            >
              {PROTOCOL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <Button variant="outline" onClick={clearLogs}>
              清空日志
            </Button>
          </div>
        </div>

        <div className="mb-3 grid gap-2 rounded-xl border border-border bg-background/45 p-2 md:grid-cols-4">
          <select
            value={transportFilter}
            onChange={(event) => setTransportFilter(event.target.value as TransportKind | "all")}
            className="rounded-lg border border-border bg-background/60 px-2 py-1.5 text-xs text-foreground/80 outline-none"
          >
            {TRANSPORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            value={actionFilter}
            onChange={(event) => setActionFilter(event.target.value as EventAction | "all")}
            className="rounded-lg border border-border bg-background/60 px-2 py-1.5 text-xs text-foreground/80 outline-none"
          >
            {ACTION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            value={levelFilter}
            onChange={(event) => setLevelFilter(event.target.value as LogLevel | "all")}
            className="rounded-lg border border-border bg-background/60 px-2 py-1.5 text-xs text-foreground/80 outline-none"
          >
            {LEVEL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <select
            value={sessionFilter}
            onChange={(event) => setSessionFilter(event.target.value)}
            className="rounded-lg border border-border bg-background/60 px-2 py-1.5 text-xs text-foreground/80 outline-none"
          >
            {sessionOptions.map((option) => (
              <option key={option} value={option}>
                {option === "all" ? "全部会话" : option}
              </option>
            ))}
          </select>
        </div>

        <div
          ref={parentRef}
          className="relative min-h-0 flex-1 overflow-auto rounded-xl border border-border bg-background/50"
        >
          <div style={{ height: `${totalSize}px`, position: "relative" }}>
            {items.map((item) => {
              const log = filteredLogs[item.index];
              const frameText = mode === "hex" ? log.frame?.hex ?? "" : log.frame?.text ?? "";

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
                  <div className="flex flex-wrap items-center gap-2 text-xs text-foreground/60">
                    <span>{formatTs(log.ts_ms)}</span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-foreground/80">
                      {log.transport}
                    </span>
                    <span>{log.action}</span>
                    <span className={levelClass(log.level)}>{log.level}</span>
                    {protocolMode === "iec104" && log.frame?.hex ? (
                      <button
                        type="button"
                        onClick={() => setDetailLogId(log.id)}
                        className="rounded border border-primary/45 px-1.5 py-0.5 text-[11px] text-primary/90 hover:bg-primary/12"
                      >
                        IEC104详情
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-1 text-xs text-foreground/70">
                    {log.session_id}
                    {log.peer_id ? ` -> ${log.peer_id}` : ""}
                  </div>

                  {log.message ? <div className="mt-1 text-sm text-foreground/90">{log.message}</div> : null}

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

      {protocolMode === "iec104" && detailLog ? (
        <Iec104Drawer log={detailLog} onClose={() => setDetailLogId("")} />
      ) : null}
    </>
  );
}
