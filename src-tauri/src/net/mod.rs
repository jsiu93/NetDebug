/**
 * [INPUT]: 依赖 tauri 事件发射能力，依赖各网络子模块暴露的结构与命令
 * [OUTPUT]: 对外提供网络模块统一导出和事件发射入口
 * [POS]: net 子系统总线层，负责跨模块共享常量与公共工具
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
pub mod codec;
pub mod commands;
pub mod state;
pub mod tcp_client;
pub mod tcp_server;
pub mod types;
pub mod udp_peer;

use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter};
use tracing::error;

use crate::net::types::NetEvent;

pub const NET_EVENT: &str = "net://event";

pub fn now_ms() -> u64 {
    match SystemTime::now().duration_since(UNIX_EPOCH) {
        Ok(duration) => duration.as_millis() as u64,
        Err(_) => 0,
    }
}

pub fn emit(app: &AppHandle, event: NetEvent) {
    if let Err(err) = app.emit(NET_EVENT, event) {
        error!("事件发射失败: {err}");
    }
}
