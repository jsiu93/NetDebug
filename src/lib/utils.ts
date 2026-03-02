/**
 * [INPUT]: 依赖 clsx 与 tailwind-merge，接收样式片段列表
 * [OUTPUT]: 对外提供 cn 工具函数，合并冲突类名
 * [POS]: 前端样式工具层，被 UI 原子组件统一复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
