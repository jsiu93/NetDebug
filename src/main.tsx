/**
 * [INPUT]: 依赖 ReactDOM 与根组件 App
 * [OUTPUT]: 对外提供前端启动入口并渲染应用
 * [POS]: src 的入口文件，连接浏览器容器与应用根组件
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
