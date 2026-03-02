/**
 * [INPUT]: 依赖 tauri 的 Builder 与 State 注入机制，依赖 net 模块的命令集合
 * [OUTPUT]: 对外提供 run 启动函数，装配 NetDebug 的后端运行时
 * [POS]: src-tauri 的应用装配层，连接 Tauri 生命周期与网络命令系统
 * [PROTOCOL]: 变更时更新此头部，然后检查 AGENTS.md
 */
mod net;

use std::sync::Arc;

use tracing::{error, info};

pub fn run() {
    tracing_subscriber::fmt()
        .with_max_level(tracing::Level::INFO)
        .with_target(false)
        .compact()
        .init();

    let state = Arc::new(net::state::NetworkState::default());

    tauri::Builder::default()
        .setup(|app| {
            info!("应用启动完成");
            let handle = app.handle();
            net::emit(
                &handle,
                net::types::NetEvent::info_system("应用启动", "系统初始化完成"),
            );
            Ok(())
        })
        .manage(state)
        .invoke_handler(tauri::generate_handler![
            net::commands::create_tcp_client,
            net::commands::send_tcp_client,
            net::commands::close_tcp_client,
            net::commands::start_tcp_server,
            net::commands::send_tcp_server_client,
            net::commands::stop_tcp_server,
            net::commands::create_udp_peer,
            net::commands::send_udp,
            net::commands::close_udp_peer,
            net::commands::get_session_snapshot
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|err| {
            error!("应用异常退出: {err}");
        });
}
