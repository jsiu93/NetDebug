/**
 * [INPUT]: 依赖 React button 属性与样式合并工具 cn
 * [OUTPUT]: 对外提供统一按钮组件，覆盖主次危险三种视觉层级
 * [POS]: UI 原子层的交互基元，被所有业务组件复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { forwardRef } from "react";
import type { ButtonHTMLAttributes } from "react";

import { cn } from "../../lib/utils";

type Variant = "default" | "outline" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

const variantClass: Record<Variant, string> = {
  default:
    "bg-primary text-black hover:brightness-110 disabled:bg-muted disabled:text-foreground/50",
  outline:
    "border border-border bg-transparent text-foreground hover:bg-card/80",
  danger:
    "bg-danger text-white hover:brightness-110 disabled:bg-muted disabled:text-foreground/50"
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", ...props }, ref) => (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center rounded-xl px-3 py-2 text-sm font-semibold transition",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70",
        variantClass[variant],
        className
      )}
      {...props}
    />
  )
);

Button.displayName = "Button";
