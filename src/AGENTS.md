# src/
> L2 | 父级: /AGENTS.md

成员清单
main.tsx: 前端入口，挂载 React 根节点
App.tsx: 页面骨架与运行时事件订阅编排，聚合全局状态条与核心布局
index.css: 全局主题变量与基础样式
types/net.ts: 前后端通信类型契约，约束命令与事件结构
lib/tauri.ts: Tauri invoke 与事件监听封装
lib/utils.ts: 共享样式工具函数
lib/iec104.ts: IEC104 报文解析器，提供 APDU/ASDU 结构化解析
store/useNetStore.ts: Zustand 全局状态，管理会话日志与 Toast
components/ConnectionPanel.tsx: 连接域门面组件，编排会话导航与协议配置
components/connection/SessionPicker.tsx: 协议页签与会话选择组件，降低多连接操作负担
components/connection/TransportConfigPanel.tsx: 当前协议配置表单组件，承载连接生命周期操作
components/InputArea.tsx: 输入发送区域，支持 HEX 与文本模式切换
components/LogView.tsx: 日志视图，支持虚拟列表、筛选与协议详情抽屉
components/ui/button.tsx: 按钮原子组件，统一交互样式
components/ui/card.tsx: 卡片原子组件，统一容器语义

法则: 成员完整·一行一文件·父级链接·技术词前置
[PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
