# NetDebug - 跨平台网络调试助手
Rust + Tauri 2.0 + Tokio + React + TypeScript + Vite + TailwindCSS + Zustand

<directory>
src/ - 前端应用层与状态管理 (6子目录: components, lib, store...)
src-tauri/ - 后端命令层与异步网络运行时 (3子目录: src, capabilities, icons)
</directory>

<config>
README.md - 项目使用说明与本地调试入口
package.json - 前端依赖与脚本入口
vite.config.ts - 前端开发与构建配置
tailwind.config.ts - 设计令牌与主题配置
src-tauri/tauri.conf.json - 桌面端窗口与打包配置
src-tauri/Cargo.toml - Rust 依赖与 crate 配置
</config>

法则: 极简·稳定·导航·版本精确
