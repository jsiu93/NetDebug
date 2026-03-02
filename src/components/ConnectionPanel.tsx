/**
 * [INPUT]: 依赖 netApi 命令封装与全局 store 的会话选择能力
 * [OUTPUT]: 对外提供 TCP/UDP 连接创建关闭与会话切换界面
 * [POS]: 连接管理域的主面板，负责会话生命周期操作
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { useMemo, useState } from "react";

import { netApi } from "../lib/tauri";
import { useNetStore } from "../store/useNetStore";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

interface ConnectionPanelProps {
  onRefresh: () => Promise<void>;
}

export function ConnectionPanel({ onRefresh }: ConnectionPanelProps) {
  const sessions = useNetStore((state) => state.sessions);
  const selectedSessionId = useNetStore((state) => state.selectedSessionId);
  const selectedPeerId = useNetStore((state) => state.selectedPeerId);
  const activeTransport = useNetStore((state) => state.activeTransport);
  const setActiveTarget = useNetStore((state) => state.setActiveTarget);

  const [tcpClientHost, setTcpClientHost] = useState("127.0.0.1");
  const [tcpClientPort, setTcpClientPort] = useState("9000");
  const [autoReconnect, setAutoReconnect] = useState(true);
  const [heartbeatEnabled, setHeartbeatEnabled] = useState(false);
  const [heartbeatInterval, setHeartbeatInterval] = useState("5000");
  const [heartbeatPayload, setHeartbeatPayload] = useState("ping");

  const [tcpServerHost, setTcpServerHost] = useState("0.0.0.0");
  const [tcpServerPort, setTcpServerPort] = useState("9000");

  const [udpHost, setUdpHost] = useState("0.0.0.0");
  const [udpPort, setUdpPort] = useState("9100");
  const [udpBroadcast, setUdpBroadcast] = useState(false);

  const activeServerClients = useMemo(
    () =>
      sessions.tcp_servers.find((item) => item.id === selectedSessionId)?.client_ids ?? [],
    [sessions.tcp_servers, selectedSessionId]
  );

  async function refreshAfter(action: Promise<unknown>) {
    await action;
    await onRefresh();
  }

  async function handleCreateTcpClient() {
    const port = Number.parseInt(tcpClientPort, 10);
    if (Number.isNaN(port)) {
      return;
    }
    await refreshAfter(
      netApi.createTcpClient({
        host: tcpClientHost,
        port,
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

  async function handleCloseTcpClient() {
    if (activeTransport !== "tcp_client" || !selectedSessionId) {
      return;
    }
    await refreshAfter(netApi.closeTcpClient(selectedSessionId));
  }

  async function handleCreateTcpServer() {
    const port = Number.parseInt(tcpServerPort, 10);
    if (Number.isNaN(port)) {
      return;
    }
    await refreshAfter(
      netApi.startTcpServer({
        bind_host: tcpServerHost,
        bind_port: port
      })
    );
  }

  async function handleStopTcpServer() {
    if (activeTransport !== "tcp_server" || !selectedSessionId) {
      return;
    }
    await refreshAfter(netApi.stopTcpServer(selectedSessionId));
  }

  async function handleCreateUdpPeer() {
    const port = Number.parseInt(udpPort, 10);
    if (Number.isNaN(port)) {
      return;
    }
    await refreshAfter(
      netApi.createUdpPeer({
        bind_host: udpHost,
        bind_port: port,
        broadcast: udpBroadcast
      })
    );
  }

  async function handleCloseUdpPeer() {
    if (activeTransport !== "udp" || !selectedSessionId) {
      return;
    }
    await refreshAfter(netApi.closeUdpPeer(selectedSessionId));
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground/90">TCP Client</h2>
          <Button variant="danger" onClick={handleCloseTcpClient}>
            关闭选中
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Input label="Host" value={tcpClientHost} onChange={setTcpClientHost} />
          <Input label="Port" value={tcpClientPort} onChange={setTcpClientPort} />
          <Toggle label="自动重连" checked={autoReconnect} onChange={setAutoReconnect} />
          <Toggle label="心跳" checked={heartbeatEnabled} onChange={setHeartbeatEnabled} />
          {heartbeatEnabled ? (
            <>
              <Input
                label="心跳间隔(ms)"
                value={heartbeatInterval}
                onChange={setHeartbeatInterval}
              />
              <Input
                label="心跳内容"
                value={heartbeatPayload}
                onChange={setHeartbeatPayload}
              />
            </>
          ) : null}
        </div>
        <div className="mt-3 flex items-center justify-between">
          <Button onClick={handleCreateTcpClient}>新建连接</Button>
          <span className="text-xs text-foreground/60">
            {sessions.tcp_client_ids.length} 个客户端
          </span>
        </div>
      </Card>

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground/90">TCP Server</h2>
          <Button variant="danger" onClick={handleStopTcpServer}>
            停止选中
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Input label="Bind Host" value={tcpServerHost} onChange={setTcpServerHost} />
          <Input label="Bind Port" value={tcpServerPort} onChange={setTcpServerPort} />
        </div>
        <div className="mt-3 flex items-center justify-between">
          <Button onClick={handleCreateTcpServer}>启动监听</Button>
          <span className="text-xs text-foreground/60">
            {sessions.tcp_servers.length} 个服务端
          </span>
        </div>
      </Card>

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground/90">UDP Peer</h2>
          <Button variant="danger" onClick={handleCloseUdpPeer}>
            关闭选中
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Input label="Bind Host" value={udpHost} onChange={setUdpHost} />
          <Input label="Bind Port" value={udpPort} onChange={setUdpPort} />
          <Toggle label="广播模式" checked={udpBroadcast} onChange={setUdpBroadcast} />
        </div>
        <div className="mt-3 flex items-center justify-between">
          <Button onClick={handleCreateUdpPeer}>创建节点</Button>
          <span className="text-xs text-foreground/60">{sessions.udp_peer_ids.length} 个节点</span>
        </div>
      </Card>

      <Card className="p-4">
        <h2 className="mb-3 text-sm font-semibold text-foreground/90">会话选择</h2>
        <SessionGroup
          title="TCP Client"
          items={sessions.tcp_client_ids}
          selected={activeTransport === "tcp_client" ? selectedSessionId : ""}
          onSelect={(id) => setActiveTarget("tcp_client", id)}
        />
        <SessionGroup
          title="TCP Server"
          items={sessions.tcp_servers.map((item) => item.id)}
          selected={activeTransport === "tcp_server" ? selectedSessionId : ""}
          onSelect={(id) =>
            setActiveTarget(
              "tcp_server",
              id,
              sessions.tcp_servers.find((item) => item.id === id)?.client_ids[0] ?? ""
            )
          }
        />
        {activeTransport === "tcp_server" && selectedSessionId ? (
          <div className="mt-2 space-y-2 rounded-xl border border-border p-2">
            <div className="text-xs text-foreground/70">客户端会话</div>
            <div className="flex flex-wrap gap-2">
              {activeServerClients.map((item) => (
                <button
                  key={item}
                  onClick={() => setActiveTarget("tcp_server", selectedSessionId, item)}
                  className={
                    item === selectedPeerId
                      ? "rounded-md bg-primary px-2 py-1 text-xs font-semibold text-black"
                      : "rounded-md border border-border px-2 py-1 text-xs text-foreground/70"
                  }
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <SessionGroup
          title="UDP Peer"
          items={sessions.udp_peer_ids}
          selected={activeTransport === "udp" ? selectedSessionId : ""}
          onSelect={(id) => setActiveTarget("udp", id)}
        />
      </Card>
    </div>
  );
}

interface SessionGroupProps {
  title: string;
  items: string[];
  selected: string;
  onSelect: (id: string) => void;
}

function SessionGroup({ title, items, selected, onSelect }: SessionGroupProps) {
  return (
    <div className="mb-3">
      <div className="mb-2 text-xs text-foreground/60">{title}</div>
      <div className="flex flex-wrap gap-2">
        {items.length === 0 ? (
          <div className="text-xs text-foreground/40">暂无</div>
        ) : (
          items.map((item) => (
            <button
              key={item}
              onClick={() => onSelect(item)}
              className={
                item === selected
                  ? "rounded-md bg-primary px-2 py-1 text-xs font-semibold text-black"
                  : "rounded-md border border-border px-2 py-1 text-xs text-foreground/70"
              }
            >
              {item}
            </button>
          ))
        )}
      </div>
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
