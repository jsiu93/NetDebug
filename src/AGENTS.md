# src/
> L2 | 父级: /AGENTS.md

成员清单
main.tsx: 前端入口，挂载 React 根节点
App.tsx: 页面骨架与运行时事件订阅编排
index.css: 全局主题变量与基础样式
types/net.ts: 前后端通信类型契约，约束命令与事件结构
lib/tauri.ts: Tauri invoke 与事件监听封装
lib/utils.ts: 共享样式工具函数
store/useNetStore.ts: Zustand 全局状态，管理会话日志与 Toast
components/ConnectionPanel.tsx: 连接管理面板，创建关闭 TCP/UDP 会话
components/InputArea.tsx: 输入发送区域，支持 HEX 与文本模式切换
components/LogView.tsx: 日志视图，使用虚拟列表渲染高频事件
components/ui/button.tsx: 按钮原子组件，统一交互样式
components/ui/card.tsx: 卡片原子组件，统一容器语义

法则: 成员完整·一行一文件·父级链接·技术词前置
[PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
