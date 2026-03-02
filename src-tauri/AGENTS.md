# src-tauri/
> L2 | 父级: /AGENTS.md

成员清单
Cargo.toml: Rust 依赖入口，定义 Tokio 与 Tauri 能力边界
build.rs: Tauri 构建脚本，生成平台绑定元数据
tauri.conf.json: 桌面窗口与权限配置，约束运行时行为
capabilities/default.json: IPC 能力声明，放行核心命令通路
src/main.rs: 进程入口，转发到库层 run
src/lib.rs: Tauri 应用装配层，注册状态与命令
src/net/mod.rs: 网络模块总线，收敛 TCP/UDP 子系统
src/net/types.rs: 协议数据结构与事件模型定义
src/net/codec.rs: HEX 与字符串编解码工具
src/net/state.rs: 全局会话状态容器与 ID 分配器
src/net/tcp_client.rs: TCP Client 生命周期与重连心跳逻辑
src/net/tcp_server.rs: TCP Server 多客户端会话管理
src/net/udp_peer.rs: UDP Peer 单播广播收发逻辑
src/net/commands.rs: Tauri 命令入口与错误映射

法则: 成员完整·一行一文件·父级链接·技术词前置
[PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
