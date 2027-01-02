//! Liora Rust runtime entry point (Stage 1+2): config, logging, storage,
//! transport lifecycle, graceful shutdown.

mod commands;
mod config;
mod messaging;
mod plugins;
mod storage;
mod transport;

use std::sync::Arc;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let config = config::Config::from_env()?;
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| {
                format!("liora_bot_rs={},whatsapp_rust=info", config.log_level).into()
            }),
        )
        .init();

    tracing::info!(?config.database_dir, self_mode = config.self_mode, "starting Liora (rust)");

    let cold = Arc::new(storage::ColdStore::open(
        &config.app_db_path(),
        config.store_retention_days,
        config.store_max_messages,
    )?);
    let hot = Arc::new(storage::HotStore::new(
        config.hot_max_entries,
        config.hot_max_bytes,
    ));
    tracing::info!(
        entries = config.hot_max_entries,
        bytes = config.hot_max_bytes,
        "hot store bounded"
    );

    let router = Arc::new(commands::Router {
        config: Arc::new(config.clone()),
        cold: Arc::clone(&cold),
        hot,
    });

    let transport = transport::build(&config, router).await?;

    if std::env::var("LIORA_DRY_RUN").as_deref() == Ok("1") {
        tracing::info!("LIORA_DRY_RUN=1: transport built and wired; exiting before connecting");
        return Ok(());
    }

    let client = transport.client();
    let mut run = tokio::spawn(transport.run());

    let mut sigterm = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())?;
    let mut sighup = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::hangup())?;

    tokio::select! {
        _ = tokio::signal::ctrl_c() => tracing::info!("SIGINT received"),
        _ = sigterm.recv() => tracing::info!("SIGTERM received"),
        _ = sighup.recv() => tracing::info!("SIGHUP received"),
        reason = &mut run => tracing::info!(?reason, "run completed before signal"),
    }

    transport::Transport::shutdown(client, run, std::time::Duration::from_secs(15)).await;
    cold.prune()?;
    tracing::info!("Liora (rust) stopped");
    Ok(())
}
