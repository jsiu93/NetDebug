/**
 * [INPUT]: 依赖会话选择状态与 netApi 发送命令
 * [OUTPUT]: 对外提供数据输入发送界面，支持 String/HEX 即时切换
 * [POS]: 发送域的交互终端，承接用户输入并路由到当前会话
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { useState } from "react";

import { netApi } from "../lib/tauri";
import { useNetStore } from "../store/useNetStore";
import type { DataMode } from "../types/net";
import { Button } from "./ui/button";
import { Card } from "./ui/card";

export function InputArea() {
  const displayMode = useNetStore((state) => state.displayMode);
  const setDisplayMode = useNetStore((state) => state.setDisplayMode);
  const activeTransport = useNetStore((state) => state.activeTransport);
  const selectedSessionId = useNetStore((state) => state.selectedSessionId);
  const selectedPeerId = useNetStore((state) => state.selectedPeerId);

  const [inputValue, setInputValue] = useState("");
  const [udpTargetHost, setUdpTargetHost] = useState("127.0.0.1");
  const [udpTargetPort, setUdpTargetPort] = useState("9100");

  async function handleSend() {
    if (!selectedSessionId || !inputValue.trim()) {
      return;
    }

    const payload = {
      mode: displayMode,
      content: inputValue
    };

    if (activeTransport === "tcp_client") {
      await netApi.sendTcpClient(selectedSessionId, payload);
    }

    if (activeTransport === "tcp_server" && selectedPeerId) {
      await netApi.sendTcpServerClient(selectedSessionId, selectedPeerId, payload);
    }

    if (activeTransport === "udp") {
      const targetPort = Number.parseInt(udpTargetPort, 10);
      if (!Number.isNaN(targetPort)) {
        await netApi.sendUdp(selectedSessionId, udpTargetHost, targetPort, payload);
      }
    }
  }

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground/90">Input Area</h2>
        <ModeSwitch mode={displayMode} onChange={setDisplayMode} />
      </div>

      <textarea
        value={inputValue}
        onChange={(event) => setInputValue(event.target.value)}
        rows={4}
        placeholder={displayMode === "hex" ? "48 65 6C 6C 6F" : "输入待发送文本"}
        className="w-full resize-none rounded-xl border border-border bg-background/70 p-3 text-sm outline-none focus:border-primary"
      />

      {activeTransport === "udp" ? (
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-xs text-foreground/65">
            <span>Target Host</span>
            <input
              value={udpTargetHost}
              onChange={(event) => setUdpTargetHost(event.target.value)}
              className="w-full rounded-lg border border-border bg-background/70 px-2 py-2 text-sm"
            />
          </label>
          <label className="space-y-1 text-xs text-foreground/65">
            <span>Target Port</span>
            <input
              value={udpTargetPort}
              onChange={(event) => setUdpTargetPort(event.target.value)}
              className="w-full rounded-lg border border-border bg-background/70 px-2 py-2 text-sm"
            />
          </label>
        </div>
      ) : null}

      <div className="flex items-center justify-between">
        <div className="text-xs text-foreground/55">
          当前通道: {activeTransport} / {selectedSessionId || "未选择"}
          {selectedPeerId ? ` / ${selectedPeerId}` : ""}
        </div>
        <Button onClick={handleSend} disabled={!selectedSessionId}>
          发送
        </Button>
      </div>
    </Card>
  );
}

interface ModeSwitchProps {
  mode: DataMode;
  onChange: (mode: DataMode) => void;
}

function ModeSwitch({ mode, onChange }: ModeSwitchProps) {
  return (
    <div className="inline-flex rounded-lg border border-border bg-background/60 p-1">
      <button
        onClick={() => onChange("string")}
        className={
          mode === "string"
            ? "rounded-md bg-primary px-2 py-1 text-xs font-semibold text-black"
            : "rounded-md px-2 py-1 text-xs text-foreground/70"
        }
      >
        String
      </button>
      <button
        onClick={() => onChange("hex")}
        className={
          mode === "hex"
            ? "rounded-md bg-primary px-2 py-1 text-xs font-semibold text-black"
            : "rounded-md px-2 py-1 text-xs text-foreground/70"
        }
      >
        HEX
      </button>
    </div>
  );
}
