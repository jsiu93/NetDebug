# NetDebug

NetDebug 是一个基于 Tauri 2.0 的跨平台桌面网络调试助手，聚焦 TCP/UDP 收发调试、多连接会话管理与 HEX/String 双视图查看。

## 当前能力

- TCP Client
  - 支持连接目标主机端口
  - 支持自动重连
  - 支持心跳包配置
- TCP Server
  - 支持多客户端并发接入
  - 支持按客户端会话定向发送
- UDP Peer
  - 支持绑定本地地址端口
  - 支持向指定 UDP IP/端口发送消息
  - 支持广播模式开关
- 数据格式
  - 输入支持 `String / HEX` 切换
  - 输出日志支持 `String / HEX` 切换
- 观测与状态
  - 后端通过 `net://event` 事件总线推送运行时事件
  - 前端日志区域使用虚拟列表渲染，适配高频日志场景

## 技术栈

- Core: Tauri 2.0 + Rust + Tokio
- Frontend: React + TypeScript + Vite
- Styling: TailwindCSS
- State: Zustand

## 本地运行

### 1) 安装依赖

```bash
npm install
```

如果本机存在 npm 缓存权限问题，可使用项目内缓存：

```bash
npm install --cache ./.cache/npm
```

### 2) 启动桌面联调

```bash
npm run tauri dev
```

如果本机存在 cargo 缓存权限问题，可使用项目内缓存：

```bash
CARGO_HOME=$PWD/.cache/cargo npm run tauri dev
```

### 3) 仅启动前端

```bash
npm run dev
```

默认地址：`http://localhost:1420`

### 4) 构建

```bash
npm run build
```

## 调试建议

- 开启 Rust 调试日志：

```bash
RUST_LOG=debug RUST_BACKTRACE=1 CARGO_HOME=$PWD/.cache/cargo npm run tauri dev
```

- 单独检查 Rust 编译：

```bash
cd src-tauri
CARGO_HOME=$PWD/../.cache/cargo cargo check
```

## 使用说明

1. 在左侧创建 TCP Client / TCP Server / UDP Peer。
2. 在会话区选择当前目标会话。
3. 在输入区选择 `String` 或 `HEX` 模式并输入数据。
4. 点击发送，右侧日志可按当前显示模式查看收发内容。
5. 若为 UDP，先填写目标 `Target Host` 与 `Target Port` 再发送。

## 主要 IPC 命令

- `create_tcp_client`
- `send_tcp_client`
- `close_tcp_client`
- `start_tcp_server`
- `send_tcp_server_client`
- `stop_tcp_server`
- `create_udp_peer`
- `send_udp`
- `close_udp_peer`
- `get_session_snapshot`

## 项目结构

```text
.
├─ src/                 # React 前端
│  ├─ components/       # ConnectionPanel / InputArea / LogView
│  ├─ lib/              # Tauri IPC 封装与工具
│  ├─ store/            # Zustand 状态
│  └─ types/            # 前后端通信类型
└─ src-tauri/           # Rust 后端与 Tauri 配置
   ├─ src/net/          # TCP/UDP 运行器、命令、状态、编解码
   ├─ capabilities/     # 权限声明
   └─ tauri.conf.json   # 应用配置
```

