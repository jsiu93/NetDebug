/**
 * [INPUT]: 依赖 React div 属性与样式合并工具 cn
 * [OUTPUT]: 对外提供统一卡片容器组件
 * [POS]: UI 原子层的布局基元，承载连接面板与日志区域
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import type { HTMLAttributes } from "react";

import { cn } from "../../lib/utils";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-card/80 shadow-panel backdrop-blur-sm",
        className
      )}
      {...props}
    />
  );
}
