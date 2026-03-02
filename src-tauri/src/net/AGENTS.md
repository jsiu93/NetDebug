# net/
> L2 | 父级: /src-tauri/AGENTS.md

成员清单
mod.rs: 网络子系统汇聚层，导出统一事件与模块入口
types.rs: 网络配置与事件载荷类型，定义前后端契约
codec.rs: 文本与 HEX 编解码实现，统一输入输出语义
state.rs: 全局会话状态与句柄存储，维护并发访问边界
tcp_client.rs: TCP 客户端连接管理，处理重连与心跳
tcp_server.rs: TCP 服务端监听与多客户端会话路由
udp_peer.rs: UDP 节点收发实现，支持广播开关
commands.rs: Tauri command 到运行时逻辑的适配层

法则: 成员完整·一行一文件·父级链接·技术词前置
[PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
