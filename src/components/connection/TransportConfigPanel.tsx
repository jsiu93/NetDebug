/**
 * [INPUT]: 依赖 netApi 调用后端命令，依赖 activeTransport 与 selectedSessionId 决定操作目标
 * [OUTPUT]: 对外提供当前协议的创建关闭配置表单
 * [POS]: connection 子模块的执行层，承载连接生命周期操作
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { useState } from "react";

import { netApi } from "../../lib/tauri";
import type { TransportKind } from "../../types/net";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

type PrimaryTransport = Exclude<TransportKind, "system">;

interface TransportConfigPanelProps {
  activeTransport: PrimaryTransport;
  selectedSessionId: string;
  onRefresh: () => Promise<void>;
}

interface FormProps {
  selectedSessionId: string;
  onRefresh: () => Promise<void>;
}

export function TransportConfigPanel({
  activeTransport,
  selectedSessionId,
  onRefresh
}: TransportConfigPanelProps) {
  return (
    <Card className="p-4">
      {activeTransport === "tcp_client" ? (
        <TcpClientForm selectedSessionId={selectedSessionId} onRefresh={onRefresh} />
      ) : null}
      {activeTransport === "tcp_server" ? (
        <TcpServerForm selectedSessionId={selectedSessionId} onRefresh={onRefresh} />
      ) : null}
      {activeTransport === "udp" ? (
        <UdpPeerForm selectedSessionId={selectedSessionId} onRefresh={onRefresh} />
      ) : null}
    </Card>
  );
}

function TcpClientForm({ selectedSessionId, onRefresh }: FormProps) {
  const [host, setHost] = useState("127.0.0.1");
  const [port, setPort] = useState("9000");
  const [autoReconnect, setAutoReconnect] = useState(true);
  const [heartbeatEnabled, setHeartbeatEnabled] = useState(false);
  const [heartbeatInterval, setHeartbeatInterval] = useState("5000");
  const [heartbeatPayload, setHeartbeatPayload] = useState("ping");

  async function refreshAfter(action: Promise<unknown>) {
    await action;
    await onRefresh();
  }

  async function handleCreate() {
    const parsedPort = Number.parseInt(port, 10);
    if (Number.isNaN(parsedPort)) {
      return;
    }
    await refreshAfter(
      netApi.createTcpClient({
        host,
        port: parsedPort,
        auto_reconnect: autoReconnect,
        reconnect_delay_ms: 800,
        heartbeat: heartbeatEnabled
          ? {
              interval_ms: Number.parseInt(heartbeatInterval, 10) || 5000,
              payload: { mode: "string", content: heartbeatPayload }
            }
          : null
      })
    );
  }

  async function handleClose() {
    if (!selectedSessionId) {
      return;
    }
    await refreshAfter(netApi.closeTcpClient(selectedSessionId));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground/90">TCP Client 配置</h2>
        <Button variant="danger" onClick={handleClose} disabled={!selectedSessionId}>
          关闭选中
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Input label="Host" value={host} onChange={setHost} />
        <Input label="Port" value={port} onChange={setPort} />
        <Toggle label="自动重连" checked={autoReconnect} onChange={setAutoReconnect} />
        <Toggle label="启用心跳" checked={heartbeatEnabled} onChange={setHeartbeatEnabled} />
        {heartbeatEnabled ? (
          <>
            <Input label="心跳间隔(ms)" value={heartbeatInterval} onChange={setHeartbeatInterval} />
            <Input label="心跳内容" value={heartbeatPayload} onChange={setHeartbeatPayload} />
          </>
        ) : null}
      </div>

      <Button onClick={handleCreate}>新建连接</Button>
    </div>
  );
}

function TcpServerForm({ selectedSessionId, onRefresh }: FormProps) {
  const [bindHost, setBindHost] = useState("0.0.0.0");
  const [bindPort, setBindPort] = useState("9000");

  async function refreshAfter(action: Promise<unknown>) {
    await action;
    await onRefresh();
  }

  async function handleStart() {
    const parsedPort = Number.parseInt(bindPort, 10);
    if (Number.isNaN(parsedPort)) {
      return;
    }
    await refreshAfter(
      netApi.startTcpServer({
        bind_host: bindHost,
        bind_port: parsedPort
      })
    );
  }

  async function handleStop() {
    if (!selectedSessionId) {
      return;
    }
    await refreshAfter(netApi.stopTcpServer(selectedSessionId));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground/90">TCP Server 配置</h2>
        <Button variant="danger" onClick={handleStop} disabled={!selectedSessionId}>
          停止选中
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Input label="Bind Host" value={bindHost} onChange={setBindHost} />
        <Input label="Bind Port" value={bindPort} onChange={setBindPort} />
      </div>

      <Button onClick={handleStart}>启动监听</Button>
    </div>
  );
}

function UdpPeerForm({ selectedSessionId, onRefresh }: FormProps) {
  const [bindHost, setBindHost] = useState("0.0.0.0");
  const [bindPort, setBindPort] = useState("9100");
  const [broadcast, setBroadcast] = useState(false);

  async function refreshAfter(action: Promise<unknown>) {
    await action;
    await onRefresh();
  }

  async function handleCreate() {
    const parsedPort = Number.parseInt(bindPort, 10);
    if (Number.isNaN(parsedPort)) {
      return;
    }
    await refreshAfter(
      netApi.createUdpPeer({
        bind_host: bindHost,
        bind_port: parsedPort,
        broadcast
      })
    );
  }

  async function handleClose() {
    if (!selectedSessionId) {
      return;
    }
    await refreshAfter(netApi.closeUdpPeer(selectedSessionId));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground/90">UDP Peer 配置</h2>
        <Button variant="danger" onClick={handleClose} disabled={!selectedSessionId}>
          关闭选中
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Input label="Bind Host" value={bindHost} onChange={setBindHost} />
        <Input label="Bind Port" value={bindPort} onChange={setBindPort} />
        <Toggle label="广播模式" checked={broadcast} onChange={setBroadcast} />
      </div>

      <Button onClick={handleCreate}>创建节点</Button>
    </div>
  );
}

interface InputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

function Input({ label, value, onChange }: InputProps) {
  return (
    <label className="space-y-1 text-xs text-foreground/65">
      <span>{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-border bg-background/70 px-2 py-2 text-sm"
      />
    </label>
  );
}

interface ToggleProps {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}

function Toggle({ label, checked, onChange }: ToggleProps) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex items-center justify-between rounded-lg border border-border bg-background/60 px-2 py-2 text-xs"
    >
      <span>{label}</span>
      <span
        className={
          checked
            ? "rounded-full bg-success px-2 py-1 text-[11px] text-black"
            : "rounded-full border border-border px-2 py-1 text-[11px]"
        }
      >
        {checked ? "开" : "关"}
      </span>
    </button>
  );
}
