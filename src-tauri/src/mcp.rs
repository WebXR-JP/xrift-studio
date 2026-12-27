use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::ffi::OsStr;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, ExitStatus, Output, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{oneshot, Mutex, Semaphore};

#[path = "mcp_cli.rs"]
pub mod cli;

const MCP_SERVER_NAME: &str = "xrift-studio";
const MCP_PROTOCOL_VERSION: &str = "2025-06-18";
const MCP_RENDEZVOUS_SCHEMA_VERSION: u32 = 1;
const MCP_EVENT_NAME: &str = "xrift-mcp-editor-request";
const MCP_REQUEST_TIMEOUT_SECONDS: u64 = 180;
// Publishing compiles, runs `xrift check --build` and uploads, so it can run
// for many minutes. Opening a project also loads a lazily bundled Editor.
const MCP_LONG_REQUEST_TIMEOUT_SECONDS: u64 = 1_800;
const MCP_INITIAL_MESSAGE_TIMEOUT_SECONDS: u64 = 5;
const MCP_EDITOR_QUEUE_TIMEOUT_MILLISECONDS: u64 = 2_000;
// WebKit can throttle a background window's JavaScript timers to roughly one
// minute while the user's MCP client is in the foreground. Keep the lease
// comfortably beyond that interval; navigating away still clears it eagerly.
const MCP_EDITOR_HEARTBEAT_TIMEOUT_MILLISECONDS: u64 = 120_000;
const MCP_MAX_CONCURRENT_CONNECTIONS: usize = 32;
const MCP_MAX_MESSAGE_BYTES: usize = 1024 * 1024;
const MCP_MAX_RESPONSE_BYTES: usize = 32 * 1024 * 1024;
const MCP_MAX_CLIENT_NAME_CHARS: usize = 128;
// The allow-list is generated from src/lib/visual-editor/mcp-tool-registry.ts,
// the one place a tool is declared. Rust matches names and forwards; it never
// interprets them, so it has no reason to keep a second copy of the list.
include!("mcp_tool_names.rs");
static MCP_MONOTONIC_START: OnceLock<Instant> = OnceLock::new();

pub struct XriftMcpBrokerState {
    pending: Mutex<HashMap<String, oneshot::Sender<XriftMcpEditorResponse>>>,
    request_lock: Mutex<()>,
    editor_heartbeat: AtomicU64,
    connections: Semaphore,
}

impl Default for XriftMcpBrokerState {
    fn default() -> Self {
        Self {
            pending: Mutex::new(HashMap::new()),
            request_lock: Mutex::new(()),
            editor_heartbeat: AtomicU64::new(0),
            connections: Semaphore::new(MCP_MAX_CONCURRENT_CONNECTIONS),
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct XriftMcpRendezvous {
    schema_version: u32,
    host: String,
    port: u16,
    token: String,
    pid: u32,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct XriftMcpToolRequest {
    id: String,
    tool: String,
    #[serde(default)]
    arguments: Value,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct XriftMcpBrokerEnvelope {
    token: String,
    client_name: String,
    request: XriftMcpToolRequest,
}

enum LimitedLine {
    Eof,
    Line(Vec<u8>),
    TooLarge,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct XriftMcpEditorRequestEvent {
    id: String,
    client_name: String,
    tool: String,
    arguments: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    internal_generation_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    internal_scope: Option<Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct XriftMcpEditorError {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct XriftMcpEditorResponse {
    pub id: String,
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<XriftMcpEditorError>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct XriftMcpClientStatus {
    pub id: String,
    pub label: String,
    pub installed: bool,
    pub registered: bool,
    pub needs_update: bool,
    pub auto_update_allowed: bool,
    pub message: String,
}

struct ClientRegistration {
    registered: bool,
    command: Option<PathBuf>,
}

#[derive(Clone, Copy, Debug)]
enum SupportedMcpClient {
    Codex,
    ClaudeCode,
    ClaudeDesktop,
    OpenCode,
    Cursor,
    Antigravity,
}

impl SupportedMcpClient {
    fn all() -> [Self; 6] {
        [
            Self::Codex,
            Self::ClaudeCode,
            Self::ClaudeDesktop,
            Self::OpenCode,
            Self::Cursor,
            Self::Antigravity,
        ]
    }

    fn id(self) -> &'static str {
        match self {
            Self::Codex => "codex",
            Self::ClaudeCode => "claude-code",
            Self::ClaudeDesktop => "claude-desktop",
            Self::OpenCode => "opencode",
            Self::Cursor => "cursor",
            Self::Antigravity => "antigravity",
        }
    }

    fn label(self) -> &'static str {
        match self {
            Self::Codex => "Codex",
            Self::ClaudeCode => "Claude Code",
            Self::ClaudeDesktop => "Claude Desktop / Cowork",
            Self::OpenCode => "OpenCode",
            Self::Cursor => "Cursor",
            Self::Antigravity => "Antigravity",
        }
    }

    fn command_name(self) -> Option<&'static str> {
        match self {
            Self::Codex => Some("codex"),
            Self::ClaudeCode => Some("claude"),
            Self::ClaudeDesktop => None,
            Self::OpenCode => Some("opencode"),
            Self::Cursor => Some("cursor"),
            Self::Antigravity => Some("agy"),
        }
    }

    fn parse(value: &str) -> Option<Self> {
        Self::all().into_iter().find(|client| client.id() == value)
    }
}

pub fn start_broker(app: &AppHandle) -> Result<(), String> {
    let Some(session_token) = create_session_token() else {
        // The AI editor bridge is optional; the editor must still start.
        eprintln!(
            "XRift Studio MCP broker disabled: OS randomness is unavailable, \
             so no session token could be generated."
        );
        return Ok(());
    };
    let listener = std::net::TcpListener::bind(("127.0.0.1", 0))
        .map_err(|error| format!("AI編集用の接続を開始できません: {error}"))?;
    listener
        .set_nonblocking(true)
        .map_err(|error| format!("AI編集用の接続を初期化できません: {error}"))?;
    let port = listener
        .local_addr()
        .map_err(|error| format!("AI編集用のポートを取得できません: {error}"))?
        .port();
    let rendezvous_path = rendezvous_path(app)?;
    let rendezvous = XriftMcpRendezvous {
        schema_version: MCP_RENDEZVOUS_SCHEMA_VERSION,
        host: "127.0.0.1".to_string(),
        port,
        token: session_token,
        pid: std::process::id(),
    };
    write_private_json(&rendezvous_path, &rendezvous)?;

    let token = rendezvous.token;
    let app_handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let listener = match TcpListener::from_std(listener) {
            Ok(listener) => listener,
            Err(error) => {
                eprintln!("XRift Studio MCP broker could not start: {error}");
                return;
            }
        };
        loop {
            match listener.accept().await {
                Ok((stream, _address)) => {
                    let app_handle = app_handle.clone();
                    let token = token.clone();
                    tauri::async_runtime::spawn(async move {
                        if let Err(error) =
                            handle_broker_connection(app_handle, stream, token).await
                        {
                            eprintln!("XRift Studio MCP broker request failed: {error}");
                        }
                    });
                }
                Err(error) => {
                    eprintln!("XRift Studio MCP broker stopped: {error}");
                    break;
                }
            }
        }
    });
    Ok(())
}

#[tauri::command]
pub async fn complete_xrift_mcp_request(
    state: State<'_, XriftMcpBrokerState>,
    response: XriftMcpEditorResponse,
) -> Result<(), String> {
    let sender = state
        .pending
        .lock()
        .await
        .remove(&response.id)
        .ok_or_else(|| "AI編集の要求は完了済みか、時間切れです".to_string())?;
    sender
        .send(response)
        .map_err(|_| "AI編集用の接続へ結果を返せませんでした".to_string())
}

#[tauri::command]
pub fn set_xrift_mcp_editor_ready(state: State<'_, XriftMcpBrokerState>, ready: bool) {
    state.editor_heartbeat.store(
        if ready { mcp_monotonic_tick() } else { 0 },
        Ordering::Release,
    );
}

#[tauri::command]
pub async fn detect_xrift_mcp_clients(app: AppHandle) -> Result<Vec<XriftMcpClientStatus>, String> {
    let expected_sidecar_path = resolve_sidecar_path().ok().and_then(|source| {
        app.path().app_data_dir().ok().and_then(|directory| {
            registration_sidecar_destination(&source, &directory.join("mcp").join("bin")).ok()
        })
    });
    tauri::async_runtime::spawn_blocking(move || {
        SupportedMcpClient::all()
            .into_iter()
            .map(|client| detect_client(client, expected_sidecar_path.as_deref()))
            .collect()
    })
    .await
    .map_err(|error| format!("AIクライアントの確認に失敗しました: {error}"))
}

#[tauri::command]
pub async fn register_xrift_mcp_client(
    app: AppHandle,
    client_id: String,
) -> Result<XriftMcpClientStatus, String> {
    let client = SupportedMcpClient::parse(&client_id)
        .ok_or_else(|| "対応していないAIクライアントです".to_string())?;
    let sidecar_source_path = resolve_sidecar_path()?;
    let sidecar_install_directory = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("アプリのデータ保存先を取得できません: {error}"))?
        .join("mcp")
        .join("bin");
    let rendezvous_path = rendezvous_path(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        if is_managed_config_client(client) && !managed_config_client_installed(client) {
            return Err(format!(
                "{}が見つかりません。先にAIクライアントをインストールしてください",
                client.label()
            ));
        }
        let sidecar_path =
            install_registration_sidecar(&sidecar_source_path, &sidecar_install_directory)?;
        if is_managed_config_client(client) {
            let registered_command = managed_config_registration_command(client);
            let updating = registered_command.is_some()
                && (!managed_config_registration_enabled(client)
                    || !registered_command
                        .as_deref()
                        .is_some_and(|command| same_path(command, &sidecar_path)));
            register_managed_config_client(client, &sidecar_path, &rendezvous_path)?;
            return Ok(client_status(
                client,
                true,
                true,
                if updating {
                    "更新しました。再起動してください"
                } else {
                    "登録しました。再起動してください"
                },
            ));
        }
        let executable = find_client_executable(client).ok_or_else(|| {
            format!(
                "{}が見つかりません。先にAIクライアントをインストールしてください",
                client.label()
            )
        })?;
        let registration = client_registration(client, &executable);
        if registration.registered
            && registration
                .command
                .as_deref()
                .is_some_and(|command| same_path(command, &sidecar_path))
        {
            return Ok(client_status(client, true, true, "登録済み"));
        }
        let updating = registration.registered;
        if updating && matches!(client, SupportedMcpClient::ClaudeCode) {
            let remove_status = run_client_command(
                &executable,
                &[
                    "mcp".into(),
                    "remove".into(),
                    "--scope".into(),
                    "user".into(),
                    MCP_SERVER_NAME.into(),
                ],
            )
            .map_err(|error| format!("Claude Codeの以前の登録を更新できません: {error}"))?;
            if !remove_status.success() {
                return Err("Claude Codeの以前の登録を更新できませんでした".to_string());
            }
        }
        let arguments = registration_arguments(client, &sidecar_path, &rendezvous_path)
            .ok_or_else(|| "このAIクライアントはCLI登録に対応していません".to_string())?;
        let status = run_client_command(&executable, &arguments)
            .map_err(|error| format!("{}への登録を開始できません: {error}", client.label()))?;
        if !status.success() {
            return Err(format!(
                "{}へ登録できませんでした。AIクライアント側のMCP設定を確認してください",
                client.label()
            ));
        }
        Ok(client_status(
            client,
            true,
            true,
            if updating {
                "更新しました"
            } else {
                "登録しました"
            },
        ))
    })
    .await
    .map_err(|error| format!("AIクライアントへの登録に失敗しました: {error}"))?
}

fn registration_arguments(
    client: SupportedMcpClient,
    sidecar_path: &Path,
    rendezvous_path: &Path,
) -> Option<Vec<String>> {
    let mut arguments: Vec<String> = match client {
        SupportedMcpClient::Codex => vec![
            "mcp".into(),
            "add".into(),
            MCP_SERVER_NAME.into(),
            "--".into(),
        ],
        SupportedMcpClient::ClaudeCode => vec![
            "mcp".into(),
            "add".into(),
            "--scope".into(),
            "user".into(),
            MCP_SERVER_NAME.into(),
            // Claude Code parses subprocess flags as its own options unless
            // the command is introduced by the explicit stdio separator.
            "--".into(),
        ],
        SupportedMcpClient::ClaudeDesktop
        | SupportedMcpClient::OpenCode
        | SupportedMcpClient::Cursor
        | SupportedMcpClient::Antigravity => return None,
    };
    arguments.push(sidecar_path.to_string_lossy().into_owned());
    arguments.push("--rendezvous".into());
    arguments.push(rendezvous_path.to_string_lossy().into_owned());
    Some(arguments)
}

async fn handle_broker_connection(
    app: AppHandle,
    stream: TcpStream,
    expected_token: String,
) -> Result<(), String> {
    let state = app.state::<XriftMcpBrokerState>();
    let _connection_permit = state
        .connections
        .try_acquire()
        .map_err(|_| "AI編集の同時接続数が上限に達しました".to_string())?;
    let (reader, mut writer) = stream.into_split();
    let reader = tokio::io::BufReader::new(reader);
    let mut line = String::new();
    let bytes = tokio::time::timeout(
        Duration::from_secs(MCP_INITIAL_MESSAGE_TIMEOUT_SECONDS),
        reader
            .take((MCP_MAX_MESSAGE_BYTES + 1) as u64)
            .read_line(&mut line),
    )
    .await
    .map_err(|_| "AI編集の要求を時間内に受信できませんでした".to_string())?
    .map_err(|error| error.to_string())?;
    if bytes == 0 || bytes > MCP_MAX_MESSAGE_BYTES {
        return Err("AI編集の要求データのサイズが不正です".to_string());
    }
    let envelope: XriftMcpBrokerEnvelope = serde_json::from_str(&line)
        .map_err(|_| "AI編集の要求データが不正です".to_string())?;
    if envelope.token != expected_token {
        return write_broker_error(
            &mut writer,
            envelope.request.id,
            "UNAUTHORIZED",
            "AI編集用の接続の認証に失敗しました",
        )
        .await;
    }
    if !MCP_TOOL_NAMES.contains(&envelope.request.tool.as_str()) {
        return write_broker_error(
            &mut writer,
            envelope.request.id,
            "TOOL_NOT_FOUND",
            "対応していないAI編集ツールです",
        )
        .await;
    }

    if !editor_heartbeat_is_fresh(
        state.editor_heartbeat.load(Ordering::Acquire),
        mcp_monotonic_tick(),
    ) {
        state.editor_heartbeat.store(0, Ordering::Release);
        return write_broker_error(
            &mut writer,
            envelope.request.id,
            "EDITOR_UNAVAILABLE",
            "XRift Studioのウィンドウが応答していません。XRift Studioを起動してから再試行してください",
        )
        .await;
    }
    let _request_guard = match tokio::time::timeout(
        Duration::from_millis(MCP_EDITOR_QUEUE_TIMEOUT_MILLISECONDS),
        state.request_lock.lock(),
    )
    .await
    {
        Ok(guard) => guard,
        Err(_) => {
            return write_broker_error(
                &mut writer,
                envelope.request.id,
                "EDITOR_BUSY",
                "別のAI編集を処理中です。少し待ってから最新の編集状態を取得してください",
            )
            .await;
        }
    };
    let (sender, receiver) = oneshot::channel();
    let request_id = envelope.request.id.clone();
    let request_timeout =
        request_timeout_seconds_for(&envelope.request.tool, &envelope.request.arguments);
    state
        .pending
        .lock()
        .await
        .insert(request_id.clone(), sender);
    let event = XriftMcpEditorRequestEvent {
        id: request_id.clone(),
        client_name: envelope.client_name,
        tool: envelope.request.tool,
        arguments: envelope.request.arguments,
        internal_generation_id: None,
        internal_scope: None,
    };
    let emit_result = app
        .get_webview_window("main")
        .ok_or_else(|| "エディターのウィンドウが見つかりません".to_string())?
        .emit(MCP_EVENT_NAME, event);
    if let Err(error) = emit_result {
        state.pending.lock().await.remove(&request_id);
        return write_broker_error(
            &mut writer,
            request_id,
            "EDITOR_UNAVAILABLE",
            &format!("エディターに要求を送れません: {error}"),
        )
        .await;
    }
    let response = match tokio::time::timeout(
        std::time::Duration::from_secs(request_timeout),
        receiver,
    )
    .await
    {
        Ok(Ok(response)) => response,
        Ok(Err(_)) => XriftMcpEditorResponse {
            id: request_id.clone(),
            ok: false,
            result: None,
            error: Some(editor_error(
                "EDITOR_UNAVAILABLE",
                "エディターで処理を完了できませんでした",
            )),
        },
        Err(_) => {
            state.pending.lock().await.remove(&request_id);
            state.editor_heartbeat.store(0, Ordering::Release);
            XriftMcpEditorResponse {
                id: request_id,
                ok: false,
                result: None,
                error: Some(editor_error(
                    "EDITOR_TIMEOUT",
                    "エディターの応答が時間内に完了しませんでした",
                )),
            }
        }
    };
    let payload = serde_json::to_vec(&response).map_err(|error| error.to_string())?;
    if payload.len() > MCP_MAX_RESPONSE_BYTES {
        return write_broker_error(
            &mut writer,
            response.id,
            "RESPONSE_TOO_LARGE",
            "エディターの応答がサイズの上限を超えました",
        )
        .await;
    }
    writer
        .write_all(&payload)
        .await
        .map_err(|error| error.to_string())?;
    writer
        .write_all(b"\n")
        .await
        .map_err(|error| error.to_string())
}

async fn write_broker_error(
    writer: &mut tokio::net::tcp::OwnedWriteHalf,
    id: String,
    code: &str,
    message: &str,
) -> Result<(), String> {
    let response = XriftMcpEditorResponse {
        id,
        ok: false,
        result: None,
        error: Some(editor_error(code, message)),
    };
    let payload = serde_json::to_vec(&response).map_err(|error| error.to_string())?;
    writer
        .write_all(&payload)
        .await
        .map_err(|error| error.to_string())?;
    writer
        .write_all(b"\n")
        .await
        .map_err(|error| error.to_string())
}

fn editor_error(code: &str, message: &str) -> XriftMcpEditorError {
    XriftMcpEditorError {
        code: code.to_string(),
        message: message.to_string(),
        details: None,
    }
}

/// Like `request_timeout_seconds`, for calls whose arguments turn a quick read
/// into a whole pipeline.
///
/// `get_publish_readiness` normally answers in seconds, but with `verifyBuild`
/// it runs publishing up to the upload — package install and the official
/// build included — which takes as long as publishing does.
fn request_timeout_seconds_for(tool_name: &str, arguments: &Value) -> u64 {
    if tool_name == "get_publish_readiness" && arguments.get("verifyBuild") == Some(&Value::Bool(true)) {
        return MCP_LONG_REQUEST_TIMEOUT_SECONDS;
    }
    request_timeout_seconds(tool_name)
}

/// The broker waits longer on tools whose work is a whole pipeline, not one edit.
fn request_timeout_seconds(tool_name: &str) -> u64 {
    match tool_name {
        "publish_project"
        | "create_project"
        | "open_project"
        | "close_project"
        | "duplicate_project"
        | "export_project"
        | "import_project"
        | "list_chatgpt_models"
        | "disconnect_chatgpt"
        | "create_blender_model" => MCP_LONG_REQUEST_TIMEOUT_SECONDS,
        _ => MCP_REQUEST_TIMEOUT_SECONDS,
    }
}

fn mcp_monotonic_tick() -> u64 {
    let started_at = MCP_MONOTONIC_START.get_or_init(Instant::now);
    u64::try_from(started_at.elapsed().as_millis())
        .unwrap_or(u64::MAX - 1)
        .saturating_add(1)
}

fn editor_heartbeat_is_fresh(last_heartbeat: u64, now: u64) -> bool {
    last_heartbeat > 0
        && now.saturating_sub(last_heartbeat) <= MCP_EDITOR_HEARTBEAT_TIMEOUT_MILLISECONDS
}

/// Returns `None` when OS randomness is unavailable.
///
/// This token is the only authentication on the loopback broker, so there is no
/// acceptable derived fallback: pid/port/clock inputs are all observable by a
/// local attacker. The caller skips the broker entirely instead, which leaves
/// the editor itself fully usable.
fn create_session_token() -> Option<String> {
    let mut random = [0_u8; 32];
    if getrandom::fill(&mut random).is_ok() {
        return Some(bytes_to_hex(&random));
    }
    None
}

fn bytes_to_hex(bytes: &[u8]) -> String {
    use std::fmt::Write as _;

    let mut output = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        let _ = write!(&mut output, "{byte:02x}");
    }
    output
}

fn rendezvous_path(app: &AppHandle) -> Result<PathBuf, String> {
    let root = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("アプリのデータ保存先を取得できません: {error}"))?;
    Ok(root.join("mcp").join("rendezvous.json"))
}

fn write_private_json(path: &Path, value: &impl Serialize) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| "MCP接続情報の保存先が不正です".to_string())?;
    std::fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    let payload = serde_json::to_vec(value).map_err(|error| error.to_string())?;
    write_private_bytes(path, &payload)
}

fn write_private_bytes(path: &Path, payload: &[u8]) -> Result<(), String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        let mut options = std::fs::OpenOptions::new();
        options.create(true).truncate(true).write(true).mode(0o600);
        let mut file = options.open(path).map_err(|error| error.to_string())?;
        file.write_all(&payload)
            .map_err(|error| error.to_string())?;
    }
    #[cfg(not(unix))]
    std::fs::write(path, payload).map_err(|error| error.to_string())?;
    Ok(())
}

fn detect_client(
    client: SupportedMcpClient,
    expected_sidecar_path: Option<&Path>,
) -> XriftMcpClientStatus {
    if is_managed_config_client(client) {
        if !managed_config_client_installed(client) {
            return client_status(client, false, false, "未検出");
        }
        let registered_command = managed_config_registration_command(client);
        let registered = registered_command.is_some();
        let registration_enabled = managed_config_registration_enabled(client);
        let needs_update = registered
            && (!registration_enabled
                || expected_sidecar_path.is_some_and(|expected| {
                    !expected.is_file()
                        || !registered_command
                            .as_deref()
                            .is_some_and(|command| same_path(command, expected))
                }));
        if needs_update {
            return client_update_status(client, registration_enabled);
        }
        return client_status(
            client,
            true,
            registered,
            if registered {
                "登録済み"
            } else {
                "登録できます"
            },
        );
    }
    let Some(executable) = find_client_executable(client) else {
        return client_status(client, false, false, "未検出");
    };
    let registration = client_registration(client, &executable);
    let needs_update = registration.registered
        && expected_sidecar_path.is_some_and(|expected| {
            !expected.is_file()
                || !registration
                    .command
                    .as_deref()
                    .is_some_and(|command| same_path(command, expected))
        });
    if needs_update {
        return client_update_status(client, true);
    }
    client_status(
        client,
        true,
        registration.registered,
        if registration.registered {
            "登録済み"
        } else {
            "登録できます"
        },
    )
}

fn client_status(
    client: SupportedMcpClient,
    installed: bool,
    registered: bool,
    message: &str,
) -> XriftMcpClientStatus {
    XriftMcpClientStatus {
        id: client.id().to_string(),
        label: client.label().to_string(),
        installed,
        registered,
        needs_update: false,
        auto_update_allowed: true,
        message: message.to_string(),
    }
}

fn client_update_status(
    client: SupportedMcpClient,
    auto_update_allowed: bool,
) -> XriftMcpClientStatus {
    XriftMcpClientStatus {
        id: client.id().to_string(),
        label: client.label().to_string(),
        installed: true,
        registered: true,
        needs_update: true,
        auto_update_allowed,
        message: "MCPサーバーを更新できます".to_string(),
    }
}

fn client_registration(client: SupportedMcpClient, executable: &Path) -> ClientRegistration {
    if !matches!(
        client,
        SupportedMcpClient::Codex | SupportedMcpClient::ClaudeCode
    ) {
        return ClientRegistration {
            registered: false,
            command: None,
        };
    }
    match run_client_command_output(
        executable,
        &["mcp".into(), "get".into(), MCP_SERVER_NAME.into()],
    ) {
        Ok(output) if output.status.success() => ClientRegistration {
            registered: true,
            command: parse_registered_command(&output.stdout),
        },
        _ => ClientRegistration {
            registered: false,
            command: None,
        },
    }
}

fn find_client_executable(client: SupportedMcpClient) -> Option<PathBuf> {
    if matches!(client, SupportedMcpClient::Codex) {
        return find_codex_executable();
    }
    client.command_name().and_then(find_command_on_path)
}

fn find_codex_executable() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Some(path) = std::env::var_os("CODEX_CLI_PATH") {
        candidates.push(PathBuf::from(path));
    }
    if let Some(executable) = find_command_on_path("codex") {
        candidates.push(executable);
    }

    #[cfg(windows)]
    {
        if let Some(local_app_data) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
            candidates.extend(windows_codex_local_app_data_candidates(&local_app_data));
        }
        if let Some(app_data) = std::env::var_os("APPDATA").map(PathBuf::from) {
            candidates.extend(command_candidates(&app_data.join("npm"), "codex"));
        }
        if let Some(home) = dirs::home_dir() {
            candidates.push(
                home.join(".codex")
                    .join("packages")
                    .join("standalone")
                    .join("current")
                    .join("bin")
                    .join("codex.exe"),
            );
        }
    }

    #[cfg(not(windows))]
    {
        if let Some(home) = dirs::home_dir() {
            candidates.extend([
                home.join(".local").join("bin").join("codex"),
                home.join(".codex").join("bin").join("codex"),
                home.join(".npm-global").join("bin").join("codex"),
                home.join(".local").join("share").join("pnpm").join("codex"),
                home.join(".bun").join("bin").join("codex"),
            ]);
        }
        candidates.extend([
            PathBuf::from("/opt/homebrew/bin/codex"),
            PathBuf::from("/usr/local/bin/codex"),
            PathBuf::from("/home/linuxbrew/.linuxbrew/bin/codex"),
        ]);
    }

    for variable in ["NPM_CONFIG_PREFIX", "PNPM_HOME", "BUN_INSTALL"] {
        let Some(root) = std::env::var_os(variable).map(PathBuf::from) else {
            continue;
        };
        #[cfg(windows)]
        candidates.extend(command_candidates(&root, "codex"));
        #[cfg(not(windows))]
        {
            candidates.push(root.join("codex"));
            candidates.push(root.join("bin").join("codex"));
        }
    }

    select_codex_candidate(candidates, |candidate| {
        candidate.is_file()
            && run_client_command_output(candidate, &["--version".into()])
                .is_ok_and(|output| output.status.success())
    })
}

fn select_codex_candidate(
    candidates: impl IntoIterator<Item = PathBuf>,
    is_usable: impl Fn(&Path) -> bool,
) -> Option<PathBuf> {
    candidates
        .into_iter()
        .find(|candidate| is_usable(candidate))
}

#[cfg(windows)]
fn windows_codex_local_app_data_candidates(local_app_data: &Path) -> Vec<PathBuf> {
    let mut candidates = vec![local_app_data
        .join("Programs")
        .join("OpenAI")
        .join("Codex")
        .join("bin")
        .join("codex.exe")];
    candidates.extend(command_candidates(&local_app_data.join("pnpm"), "codex"));
    let winget_links = local_app_data
        .join("Microsoft")
        .join("WinGet")
        .join("Links");
    candidates.extend(command_candidates(&winget_links, "codex"));
    candidates.extend(find_target_suffixed_codex_commands(&winget_links));
    candidates
}

#[cfg(windows)]
fn command_candidates(directory: &Path, command_name: &str) -> Vec<PathBuf> {
    ["cmd", "bat", "exe"]
        .into_iter()
        .map(|extension| directory.join(format!("{command_name}.{extension}")))
        .collect()
}

#[cfg(windows)]
fn find_target_suffixed_codex_commands(directory: &Path) -> Vec<PathBuf> {
    let Ok(entries) = std::fs::read_dir(directory) else {
        return Vec::new();
    };
    let mut candidates: Vec<PathBuf> = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| {
            let Some(file_name) = path.file_name().and_then(OsStr::to_str) else {
                return false;
            };
            let normalized = file_name.to_ascii_lowercase();
            normalized.starts_with("codex-")
                && (normalized.ends_with(".exe")
                    || normalized.ends_with(".cmd")
                    || normalized.ends_with(".bat"))
                && path.is_file()
        })
        .collect();
    candidates.sort();
    candidates
}

fn is_managed_config_client(client: SupportedMcpClient) -> bool {
    matches!(
        client,
        SupportedMcpClient::ClaudeDesktop
            | SupportedMcpClient::OpenCode
            | SupportedMcpClient::Cursor
            | SupportedMcpClient::Antigravity
    )
}

fn managed_config_path(client: SupportedMcpClient) -> Option<PathBuf> {
    match client {
        SupportedMcpClient::ClaudeDesktop => claude_desktop_config_path(),
        SupportedMcpClient::OpenCode => opencode_config_path(),
        SupportedMcpClient::Cursor => cursor_config_path(),
        SupportedMcpClient::Antigravity => antigravity_config_path(),
        SupportedMcpClient::Codex | SupportedMcpClient::ClaudeCode => None,
    }
}

fn managed_config_client_installed(client: SupportedMcpClient) -> bool {
    let Some(config_path) = managed_config_path(client) else {
        return false;
    };
    let config_location_exists =
        config_path.is_file() || config_path.parent().is_some_and(Path::is_dir);
    let gemini_root_exists = matches!(client, SupportedMcpClient::Antigravity)
        && dirs::home_dir().is_some_and(|home| home.join(".gemini").is_dir());
    config_location_exists || gemini_root_exists || find_client_executable(client).is_some()
}

fn claude_desktop_config_path() -> Option<PathBuf> {
    dirs::config_dir().map(|directory| directory.join("Claude").join("claude_desktop_config.json"))
}

fn opencode_config_path() -> Option<PathBuf> {
    dirs::home_dir().map(|directory| {
        directory
            .join(".config")
            .join("opencode")
            .join("opencode.json")
    })
}

fn cursor_config_path() -> Option<PathBuf> {
    dirs::home_dir().map(|directory| directory.join(".cursor").join("mcp.json"))
}

fn antigravity_config_path() -> Option<PathBuf> {
    dirs::home_dir().map(|directory| {
        directory
            .join(".gemini")
            .join("config")
            .join("mcp_config.json")
    })
}

fn managed_config_registration_command(client: SupportedMcpClient) -> Option<PathBuf> {
    let config_path = managed_config_path(client)?;
    let config = read_json_file(&config_path).ok().flatten()?;
    match client {
        SupportedMcpClient::ClaudeDesktop
        | SupportedMcpClient::Cursor
        | SupportedMcpClient::Antigravity => config
            .get("mcpServers")
            .and_then(Value::as_object)
            .and_then(|servers| servers.get(MCP_SERVER_NAME))
            .and_then(Value::as_object)
            .and_then(|server| server.get("command"))
            .and_then(Value::as_str)
            .map(PathBuf::from),
        SupportedMcpClient::OpenCode => config
            .get("mcp")
            .and_then(Value::as_object)
            .and_then(|servers| servers.get(MCP_SERVER_NAME))
            .and_then(Value::as_object)
            .and_then(|server| server.get("command"))
            .and_then(Value::as_array)
            .and_then(|command| command.first())
            .and_then(Value::as_str)
            .map(PathBuf::from),
        SupportedMcpClient::Codex | SupportedMcpClient::ClaudeCode => None,
    }
}

fn managed_config_registration_enabled(client: SupportedMcpClient) -> bool {
    if !matches!(client, SupportedMcpClient::OpenCode) {
        return true;
    }
    let Some(config_path) = managed_config_path(client) else {
        return false;
    };
    read_json_file(&config_path)
        .ok()
        .flatten()
        .map(|config| opencode_registration_enabled(&config))
        .unwrap_or(true)
}

fn opencode_registration_enabled(config: &Value) -> bool {
    let Some(server) = config
        .get("mcp")
        .and_then(Value::as_object)
        .and_then(|servers| servers.get(MCP_SERVER_NAME))
        .and_then(Value::as_object)
    else {
        return true;
    };
    server.get("type").and_then(Value::as_str) == Some("local")
        && server
            .get("enabled")
            .and_then(Value::as_bool)
            .unwrap_or(true)
}

fn register_managed_config_client(
    client: SupportedMcpClient,
    sidecar_path: &Path,
    rendezvous_path: &Path,
) -> Result<(), String> {
    let config_path = managed_config_path(client)
        .ok_or_else(|| format!("{}の設定先を取得できません", client.label()))?;
    let config_directory = config_path
        .parent()
        .ok_or_else(|| format!("{}の設定先が不正です", client.label()))?;
    if matches!(client, SupportedMcpClient::ClaudeDesktop) && !config_directory.is_dir() {
        return Err(
            "Claude Desktopが見つかりません。先にClaude Desktopを起動してください".to_string(),
        );
    }
    std::fs::create_dir_all(config_directory)
        .map_err(|_| format!("{}の設定先を作成できません", client.label()))?;

    let original = if config_path.is_file() {
        let metadata = std::fs::metadata(&config_path).map_err(|error| error.to_string())?;
        if metadata.len() > MCP_MAX_MESSAGE_BYTES as u64 {
            return Err(format!("{}の設定ファイルが大きすぎます", client.label()));
        }
        Some(std::fs::read(&config_path).map_err(|error| error.to_string())?)
    } else {
        None
    };
    let config = match original.as_deref() {
        Some(bytes) if !bytes.is_empty() => serde_json::from_slice(bytes)
            .map_err(|_| format!("{}のMCP設定がJSONとして不正です", client.label()))?,
        _ => json!({}),
    };
    let config = match client {
        SupportedMcpClient::ClaudeDesktop
        | SupportedMcpClient::Cursor
        | SupportedMcpClient::Antigravity => {
            merge_mcp_servers_config(config, sidecar_path, rendezvous_path, client.label())?
        }
        SupportedMcpClient::OpenCode => {
            merge_opencode_config(config, sidecar_path, rendezvous_path)?
        }
        SupportedMcpClient::Codex | SupportedMcpClient::ClaudeCode => {
            return Err("このAIクライアントは設定ファイル登録に対応していません".to_string());
        }
    };

    if let Some(bytes) = original.as_deref() {
        write_config_backup(&config_path, bytes, client.label())?;
    }
    let mut payload = serde_json::to_vec_pretty(&config).map_err(|error| error.to_string())?;
    payload.push(b'\n');
    write_private_bytes(&config_path, &payload)
        .map_err(|_| format!("{}のMCP設定を保存できませんでした", client.label()))
}

fn read_json_file(path: &Path) -> Result<Option<Value>, String> {
    if !path.is_file() {
        return Ok(None);
    }
    let metadata = std::fs::metadata(path).map_err(|error| error.to_string())?;
    if metadata.len() > MCP_MAX_MESSAGE_BYTES as u64 {
        return Err("MCP設定ファイルが大きすぎます".to_string());
    }
    let bytes = std::fs::read(path).map_err(|error| error.to_string())?;
    if bytes.is_empty() {
        return Ok(Some(json!({})));
    }
    serde_json::from_slice(&bytes)
        .map(Some)
        .map_err(|error| error.to_string())
}

fn merge_mcp_servers_config(
    mut config: Value,
    sidecar_path: &Path,
    rendezvous_path: &Path,
    client_label: &str,
) -> Result<Value, String> {
    let root = config
        .as_object_mut()
        .ok_or_else(|| format!("{client_label}のMCP設定の最上位がJSONオブジェクトではありません"))?;
    if !root.contains_key("mcpServers") {
        root.insert("mcpServers".to_string(), json!({}));
    }
    let servers = root
        .get_mut("mcpServers")
        .and_then(Value::as_object_mut)
        .ok_or_else(|| format!("{client_label}のmcpServers設定がJSONオブジェクトではありません"))?;
    let mut server = servers
        .get(MCP_SERVER_NAME)
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    server.insert("command".to_string(), json!(sidecar_path.to_string_lossy()));
    server.insert(
        "args".to_string(),
        json!(["--rendezvous", rendezvous_path.to_string_lossy()]),
    );
    servers.insert(MCP_SERVER_NAME.to_string(), Value::Object(server));
    Ok(config)
}

fn merge_opencode_config(
    mut config: Value,
    sidecar_path: &Path,
    rendezvous_path: &Path,
) -> Result<Value, String> {
    let root = config
        .as_object_mut()
        .ok_or_else(|| "OpenCodeのMCP設定の最上位がJSONオブジェクトではありません".to_string())?;
    if !root.contains_key("mcp") {
        root.insert("mcp".to_string(), json!({}));
    }
    let servers = root
        .get_mut("mcp")
        .and_then(Value::as_object_mut)
        .ok_or_else(|| "OpenCodeのmcp設定がJSONオブジェクトではありません".to_string())?;
    let mut server = servers
        .get(MCP_SERVER_NAME)
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    server.insert("type".to_string(), json!("local"));
    server.insert(
        "command".to_string(),
        json!([
            sidecar_path.to_string_lossy(),
            "--rendezvous",
            rendezvous_path.to_string_lossy()
        ]),
    );
    server.insert("enabled".to_string(), json!(true));
    servers.insert(MCP_SERVER_NAME.to_string(), Value::Object(server));
    Ok(config)
}

fn write_config_backup(
    config_path: &Path,
    payload: &[u8],
    client_label: &str,
) -> Result<(), String> {
    let file_name = config_path
        .file_name()
        .and_then(OsStr::to_str)
        .ok_or_else(|| format!("{client_label}の設定ファイル名が不正です"))?;
    let backup_path = config_path.with_file_name(format!("{file_name}.xrift-studio.backup"));
    let mut options = std::fs::OpenOptions::new();
    options.create_new(true).write(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    match options.open(backup_path) {
        Ok(mut file) => file.write_all(payload).map_err(|error| error.to_string()),
        Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => Ok(()),
        Err(error) => Err(error.to_string()),
    }
    .map_err(|_| format!("{client_label}の設定のバックアップを作成できませんでした"))
}

fn install_registration_sidecar(source: &Path, directory: &Path) -> Result<PathBuf, String> {
    let payload = std::fs::read(source)
        .map_err(|_| "XRift Studio MCPサーバーを読み込めませんでした".to_string())?;
    let destination = registration_sidecar_destination_for_payload(&payload, directory);
    std::fs::create_dir_all(directory)
        .map_err(|_| "MCPサーバーのインストール先を作成できませんでした".to_string())?;

    if destination.is_file() {
        let installed = std::fs::read(&destination)
            .map_err(|_| "インストール済みのMCPサーバーを確認できませんでした".to_string())?;
        if installed != payload {
            return Err("インストール済みのMCPサーバーの内容を確認できませんでした".to_string());
        }
    } else {
        let mut options = std::fs::OpenOptions::new();
        options.create_new(true).write(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            options.mode(0o700);
        }
        let mut file = options
            .open(&destination)
            .map_err(|_| "MCPサーバーをインストールできませんでした".to_string())?;
        file.write_all(&payload)
            .map_err(|_| "MCPサーバーをインストールできませんでした".to_string())?;
    }

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&destination, std::fs::Permissions::from_mode(0o700))
            .map_err(|_| "MCPサーバーの実行権限を設定できませんでした".to_string())?;
    }

    destination
        .canonicalize()
        .map_err(|_| "インストールしたMCPサーバーを確認できませんでした".to_string())
}

fn registration_sidecar_destination(source: &Path, directory: &Path) -> Result<PathBuf, String> {
    let payload = std::fs::read(source)
        .map_err(|_| "XRift Studio MCPサーバーを読み込めませんでした".to_string())?;
    Ok(registration_sidecar_destination_for_payload(
        &payload, directory,
    ))
}

fn registration_sidecar_destination_for_payload(payload: &[u8], directory: &Path) -> PathBuf {
    let digest = Sha256::digest(payload);
    let digest = format!("{digest:x}");
    let suffix = if cfg!(windows) { ".exe" } else { "" };
    directory.join(format!("xrift-studio-mcp-{}{suffix}", &digest[..12]))
}

fn find_command_on_path(command_name: &str) -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    let directories: Vec<PathBuf> = std::env::split_paths(&path).collect();
    #[cfg(windows)]
    // Package-manager shims are the supported CLI entry points. A WindowsApps
    // executable can exist on PATH while rejecting direct CreateProcess calls.
    let extensions = ["cmd", "bat", "exe"];
    #[cfg(not(windows))]
    let extensions = [""];

    for extension in extensions {
        for directory in &directories {
            let file_name = if extension.is_empty() {
                command_name.to_string()
            } else {
                format!("{command_name}.{extension}")
            };
            let candidate = directory.join(file_name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

fn run_client_command(executable: &Path, arguments: &[String]) -> Result<ExitStatus, String> {
    let mut command = client_command(executable, arguments);
    command.stdout(Stdio::null()).stderr(Stdio::null());
    let child = command.spawn().map_err(|error| error.to_string())?;
    wait_for_client_command(child)
}

fn run_client_command_output(executable: &Path, arguments: &[String]) -> Result<Output, String> {
    let mut command = client_command(executable, arguments);
    command.stdout(Stdio::piped()).stderr(Stdio::null());
    let mut child = command.spawn().map_err(|error| error.to_string())?;
    let status = wait_for_client_command_status(&mut child)?;
    let mut stdout = Vec::new();
    if let Some(mut pipe) = child.stdout.take() {
        pipe.read_to_end(&mut stdout)
            .map_err(|error| error.to_string())?;
    }
    Ok(Output {
        status,
        stdout,
        stderr: Vec::new(),
    })
}

fn client_command(executable: &Path, arguments: &[String]) -> Command {
    let mut command;
    #[cfg(windows)]
    if matches!(
        executable.extension().and_then(OsStr::to_str),
        Some(extension) if extension.eq_ignore_ascii_case("cmd") || extension.eq_ignore_ascii_case("bat")
    ) {
        command = crate::background_process::command("cmd.exe");
        command.args(["/D", "/S", "/C"]);
        command.arg(executable);
        command.args(arguments);
    } else {
        command = crate::background_process::command(executable);
        command.args(arguments);
    }
    #[cfg(not(windows))]
    {
        command = crate::background_process::command(executable);
        command.args(arguments);
    }
    command
}

fn wait_for_client_command(mut child: Child) -> Result<ExitStatus, String> {
    wait_for_client_command_status(&mut child)
}

fn wait_for_client_command_status(child: &mut Child) -> Result<ExitStatus, String> {
    let deadline = Instant::now() + Duration::from_secs(30);
    loop {
        match child.try_wait().map_err(|error| error.to_string())? {
            Some(status) => return Ok(status),
            None if Instant::now() < deadline => {
                std::thread::sleep(Duration::from_millis(50));
            }
            None => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("AIクライアントのコマンドが時間内に完了しませんでした".to_string());
            }
        }
    }
}

fn parse_registered_command(stdout: &[u8]) -> Option<PathBuf> {
    String::from_utf8_lossy(stdout).lines().find_map(|line| {
        let (key, value) = line.trim().split_once(':')?;
        if !key.trim().eq_ignore_ascii_case("command") {
            return None;
        }
        let value = value.trim().trim_matches('"');
        (!value.is_empty()).then(|| PathBuf::from(value))
    })
}

fn same_path(left: &Path, right: &Path) -> bool {
    let left = left.canonicalize().unwrap_or_else(|_| left.to_path_buf());
    let right = right.canonicalize().unwrap_or_else(|_| right.to_path_buf());
    #[cfg(windows)]
    {
        left.to_string_lossy()
            .eq_ignore_ascii_case(&right.to_string_lossy())
    }
    #[cfg(not(windows))]
    {
        left == right
    }
}

fn resolve_sidecar_path() -> Result<PathBuf, String> {
    let binary_name = if cfg!(windows) {
        "xrift-studio-mcp.exe"
    } else {
        "xrift-studio-mcp"
    };
    let mut candidates = Vec::new();
    if let Ok(current_exe) = std::env::current_exe() {
        if let Some(parent) = current_exe.parent() {
            let bundled_binary_name = if cfg!(windows) {
                "xrift-studio-mcp-sidecar.exe"
            } else {
                "xrift-studio-mcp-sidecar"
            };
            candidates.push(parent.join(bundled_binary_name));
            candidates.push(parent.join(binary_name));
        }
    }
    #[cfg(debug_assertions)]
    candidates.push(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("target-mcp-sidecar")
            .join("debug")
            .join(binary_name),
    );
    #[cfg(debug_assertions)]
    candidates.push(
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("target")
            .join("debug")
            .join(binary_name),
    );
    candidates
        .into_iter()
        .find(|path| path.is_file())
        .and_then(|path| path.canonicalize().ok())
        .ok_or_else(|| {
            "XRift Studio MCPサーバーが見つかりません。アプリを再インストールしてください".to_string()
        })
}

fn mcp_authoring_instructions() -> String {
    format!("{} {}", crate::chatgpt::authoring_core_instructions(), MCP_AUTHORING_INSTRUCTIONS)
}

const MCP_AUTHORING_INSTRUCTIONS: &str = "XRift Studio edits one Scene of a world people visit together. Start with list_projects; create_project or open_project opens an Editor when needed. Read get_editor_context for current scope, revision and host-verified starterEntityIds. Never infer disposable content by a name or ID alone. For a new place those exact untouched starter Entities may be replaced; preserve authored content outside the requested scope. target=current selects the project to work in, not a requirement to reuse initial shapes. Before substantial production, resume get_world_authoring or save a short blueprint and criteria with begin_world_authoring. Keep the existing run budget unchanged and never replace it just to reset limits. get_world_authoring returns writeAdmission, terminalReason, reasons and nextActions. After a limit stop writing; reading and captures remain available. An authoring limit (including elapsed-limit from a prior or explicit maxElapsedMs) is not an account rate limit and waiting never clears it. cancel_world_authoring stops later writes and preserves saved work; after cancellation or a limit, resuming MCP writes requires checking saved work and starting a new goal with begin_world_authoring(replaceExisting:true). For static source composition, read get_world_authoring_guide(topic:r3f) and use apply_r3f_scene; update its returned root after reading get_entity_components.r3fAuthoring. For existing/catalog resources read topic:assets; for necessary complex bespoke geometry read topic:blender. When existing work must get better, read topic:refinement: reproduce the defect, fix its cause, and compare the saved result with the baseline under the same camera or the same operations. For a focal Model or an existing Model's look also read topic:model-quality. Load only the needed route, not every guide. Runtime behavior uses get_scripting_capabilities and list_script_templates; Play executes saved Scripts without sandboxing or a separate approval dialog. Read list_component_definitions for exact official fields and worldComponents placement/runtime guidance when adding functional equipment. Always send current projectId, sceneId and expectedRevision with document writes. On EDITOR_BUSY or STALE_REVISION, fetch current context and replan only unfinished changes. Save and capture_scene_view from spawn at eye height and iso; judge the actual images, record each criterion with review_world_authoring, then complete_world_authoring checks saved current evidence. A Component or Edit placeholder does not prove live or multiplayer behavior; report untested behavior. Studio ChatGPT generation uses connect_chatgpt, list_chatgpt_models and generate_chatgpt_world; follow their tool descriptions for authorization, supported reasoning and polling. Ask only for a consequential missing decision, authentication, or an unrequested destructive/external action. Play only transpiles Scripts but publishing typechecks them strictly: after Script changes run get_publish_readiness with verifyBuild:true and fix its scriptTypeErrors. Publish only when explicitly requested, using get_publish_readiness then publish_project. Otherwise finish after saving and verification. No source checkout, runner or local skill is required.";


pub fn run_stdio_server() -> Result<(), String> {
    let rendezvous_path = parse_rendezvous_argument()?;
    let stdin = std::io::stdin();
    let mut stdin = BufReader::new(stdin.lock());
    let mut stdout = std::io::stdout().lock();
    let mut client_name = "AIクライアント".to_string();
    let request_counter = AtomicU64::new(1);
    loop {
        let line = match read_limited_line(&mut stdin, MCP_MAX_MESSAGE_BYTES)
            .map_err(|error| error.to_string())?
        {
            LimitedLine::Eof => break,
            LimitedLine::TooLarge => {
                write_json_rpc_error(&mut stdout, Value::Null, -32600, "Request is too large")?;
                continue;
            }
            LimitedLine::Line(line) => line,
        };
        let message: Value = match serde_json::from_slice(&line) {
            Ok(message) => message,
            Err(_) => {
                write_json_rpc_error(&mut stdout, Value::Null, -32700, "Parse error")?;
                continue;
            }
        };
        let Some(method) = message.get("method").and_then(Value::as_str) else {
            continue;
        };
        let id = message.get("id").cloned();
        if method == "initialize" {
            if let Some(name) = message
                .pointer("/params/clientInfo/name")
                .and_then(Value::as_str)
            {
                client_name = name.chars().take(MCP_MAX_CLIENT_NAME_CHARS).collect();
            }
        }
        let Some(id) = id else {
            continue;
        };
        match method {
            "initialize" => write_json_rpc_result(
                &mut stdout,
                id,
                json!({
                    "protocolVersion": MCP_PROTOCOL_VERSION,
                    "capabilities": { "tools": { "listChanged": false } },
                    "serverInfo": { "name": MCP_SERVER_NAME, "version": env!("CARGO_PKG_VERSION") },
                    "instructions": mcp_authoring_instructions()
                }),
            )?,
            "ping" => write_json_rpc_result(&mut stdout, id, json!({}))?,
            "tools/list" => {
                write_json_rpc_result(&mut stdout, id, json!({ "tools": tool_definitions() }))?
            }
            "tools/call" => {
                let Some(tool_name) = message.pointer("/params/name").and_then(Value::as_str)
                else {
                    write_json_rpc_error(&mut stdout, id, -32602, "Tool name is required")?;
                    continue;
                };
                if !MCP_TOOL_NAMES.contains(&tool_name) {
                    write_json_rpc_error(&mut stdout, id, -32602, "Unknown tool")?;
                    continue;
                }
                let arguments = message
                    .pointer("/params/arguments")
                    .cloned()
                    .unwrap_or_else(|| json!({}));
                let internal_id = format!(
                    "{}-{}-{}",
                    std::process::id(),
                    SystemTime::now()
                        .duration_since(UNIX_EPOCH)
                        .map(|duration| duration.as_nanos())
                        .unwrap_or_default(),
                    request_counter.fetch_add(1, Ordering::Relaxed)
                );
                match proxy_tool_call(
                    &rendezvous_path,
                    &client_name,
                    XriftMcpToolRequest {
                        id: internal_id,
                        tool: tool_name.to_string(),
                        arguments,
                    },
                ) {
                    Ok(response) if response.ok => {
                        let mut result = response.result.unwrap_or_else(|| json!({}));
                        let image = if tool_name == "capture_scene_view" {
                            result.as_object_mut().and_then(|object| object.remove("image"))
                        } else { None };
                        let mut content = vec![json!({ "type": "text", "text": serde_json::to_string(&result).unwrap_or_else(|_| "{}".to_string()) })];
                        if let Some(image) = image {
                            content.push(json!({ "type": "image", "mimeType": image["mimeType"], "data": image["data"] }));
                        }
                        if tool_name == "get_world_authoring" {
                            if let Some(Value::Array(images)) = result.as_object_mut().and_then(|object| object.remove("images")) {
                                content[0] = json!({ "type": "text", "text": serde_json::to_string(&result).unwrap_or_default() });
                                for image in images {
                                    content.push(json!({ "type": "text", "text": format!("{} captureId={}", image["view"], image["captureId"]) }));
                                    content.push(json!({ "type": "image", "mimeType": image["mimeType"], "data": image["data"] }));
                                }
                            }
                        }
                        write_json_rpc_result(
                            &mut stdout,
                            id,
                            json!({
                                "content": content,
                                "structuredContent": result,
                                "isError": false
                            }),
                        )?;
                    }
                    Ok(response) => {
                        let error = response.error.unwrap_or_else(|| {
                            editor_error(
                                "EDITOR_ERROR",
                                "XRift Studio could not complete the request",
                            )
                        });
                        write_json_rpc_result(
                            &mut stdout,
                            id,
                            json!({
                                "content": [{ "type": "text", "text": format!("{}: {}", error.code, error.message) }],
                                "structuredContent": { "error": error },
                                "isError": true
                            }),
                        )?;
                    }
                    Err(error) => write_json_rpc_result(
                        &mut stdout,
                        id,
                        json!({
                            "content": [{ "type": "text", "text": format!("EDITOR_UNAVAILABLE: {error}") }],
                            "structuredContent": { "error": { "code": "EDITOR_UNAVAILABLE", "message": error } },
                            "isError": true
                        }),
                    )?,
                }
            }
            _ => write_json_rpc_error(&mut stdout, id, -32601, "Method not found")?,
        }
    }
    Ok(())
}

fn read_limited_line(reader: &mut impl BufRead, max_bytes: usize) -> std::io::Result<LimitedLine> {
    let mut line = Vec::new();
    let mut too_large = false;
    loop {
        let buffer = reader.fill_buf()?;
        if buffer.is_empty() {
            return Ok(if too_large {
                LimitedLine::TooLarge
            } else if line.is_empty() {
                LimitedLine::Eof
            } else {
                LimitedLine::Line(line)
            });
        }
        let consumed = buffer
            .iter()
            .position(|byte| *byte == b'\n')
            .map(|position| position + 1)
            .unwrap_or(buffer.len());
        let completed = buffer[consumed - 1] == b'\n';
        if !too_large {
            if line.len().saturating_add(consumed) > max_bytes {
                too_large = true;
            } else {
                line.extend_from_slice(&buffer[..consumed]);
            }
        }
        reader.consume(consumed);
        if completed {
            return Ok(if too_large {
                LimitedLine::TooLarge
            } else {
                LimitedLine::Line(line)
            });
        }
    }
}

fn parse_rendezvous_argument() -> Result<PathBuf, String> {
    let mut arguments = std::env::args_os().skip(1);
    while let Some(argument) = arguments.next() {
        if argument == OsStr::new("--rendezvous") {
            return arguments
                .next()
                .map(PathBuf::from)
                .ok_or_else(|| "--rendezvous requires a path".to_string());
        }
        if argument == OsStr::new("--help") || argument == OsStr::new("-h") {
            eprintln!("Usage: xrift-studio-mcp --rendezvous <path>");
            std::process::exit(0);
        }
    }
    std::env::var_os("XRIFT_STUDIO_MCP_RENDEZVOUS")
        .map(PathBuf::from)
        .ok_or_else(|| "XRift Studio rendezvous path is required".to_string())
}

fn proxy_tool_call(
    rendezvous_path: &Path,
    client_name: &str,
    request: XriftMcpToolRequest,
) -> Result<XriftMcpEditorResponse, String> {
    let rendezvous_metadata = std::fs::metadata(rendezvous_path)
        .map_err(|_| "Open XRift Studio before using its editor tools".to_string())?;
    if rendezvous_metadata.len() > MCP_MAX_MESSAGE_BYTES as u64 {
        return Err("XRift Studio connection information is invalid".to_string());
    }
    let payload = std::fs::read(rendezvous_path)
        .map_err(|_| "Open XRift Studio before using its editor tools".to_string())?;
    let rendezvous: XriftMcpRendezvous = serde_json::from_slice(&payload)
        .map_err(|_| "XRift Studio connection information is invalid".to_string())?;
    if rendezvous.schema_version != MCP_RENDEZVOUS_SCHEMA_VERSION || rendezvous.host != "127.0.0.1"
    {
        return Err("XRift Studio connection information is not supported".to_string());
    }
    let mut stream = std::net::TcpStream::connect_timeout(
        &std::net::SocketAddr::from(([127, 0, 0, 1], rendezvous.port)),
        std::time::Duration::from_secs(3),
    )
    .map_err(|_| "XRift Studio is not running".to_string())?;
    stream
        .set_read_timeout(Some(std::time::Duration::from_secs(
            request_timeout_seconds_for(&request.tool, &request.arguments)
                + (MCP_EDITOR_QUEUE_TIMEOUT_MILLISECONDS / 1_000)
                + 5,
        )))
        .map_err(|error| error.to_string())?;
    let envelope = XriftMcpBrokerEnvelope {
        token: rendezvous.token,
        client_name: client_name.to_string(),
        request,
    };
    serde_json::to_writer(&mut stream, &envelope).map_err(|error| error.to_string())?;
    stream.write_all(b"\n").map_err(|error| error.to_string())?;
    stream.flush().map_err(|error| error.to_string())?;
    let mut response = String::new();
    let bytes = BufReader::new(stream)
        .take((MCP_MAX_RESPONSE_BYTES + 1) as u64)
        .read_line(&mut response)
        .map_err(|error| error.to_string())?;
    if bytes == 0 || bytes > MCP_MAX_RESPONSE_BYTES {
        return Err("XRift Studio returned an invalid response".to_string());
    }
    serde_json::from_str(&response)
        .map_err(|_| "XRift Studio returned an invalid response".to_string())
}

fn write_json_rpc_result(writer: &mut impl Write, id: Value, result: Value) -> Result<(), String> {
    serde_json::to_writer(
        &mut *writer,
        &json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": result
        }),
    )
    .map_err(|error| error.to_string())?;
    writer.write_all(b"\n").map_err(|error| error.to_string())?;
    writer.flush().map_err(|error| error.to_string())
}

fn write_json_rpc_error(
    writer: &mut impl Write,
    id: Value,
    code: i32,
    message: &str,
) -> Result<(), String> {
    serde_json::to_writer(
        &mut *writer,
        &json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": { "code": code, "message": message }
        }),
    )
    .map_err(|error| error.to_string())?;
    writer.write_all(b"\n").map_err(|error| error.to_string())?;
    writer.flush().map_err(|error| error.to_string())
}

fn texture_import_settings_schema(require_non_empty: bool) -> Value {
    let mut schema = json!({
        "type": "object",
        "properties": {
            "colorSpace": {
                "type": "string",
                "enum": ["auto", "srgb", "linear"]
            },
            "generateMipmaps": { "type": "boolean" },
            "flipY": { "type": "boolean" },
            "resize": {
                "oneOf": [
                    {
                        "type": "object",
                        "properties": {
                            "mode": { "const": "original" }
                        },
                        "required": ["mode"],
                        "additionalProperties": false
                    },
                    {
                        "type": "object",
                        "properties": {
                            "mode": { "const": "max-size" },
                            "maxSize": {
                                "type": "integer",
                                "minimum": 1,
                                "maximum": 16384
                            }
                        },
                        "required": ["mode", "maxSize"],
                        "additionalProperties": false
                    }
                ]
            },
            "sampler": {
                "type": "object",
                "properties": {
                    "wrapS": {
                        "type": "string",
                        "enum": ["repeat", "clamp-to-edge", "mirrored-repeat"]
                    },
                    "wrapT": {
                        "type": "string",
                        "enum": ["repeat", "clamp-to-edge", "mirrored-repeat"]
                    },
                    "magFilter": {
                        "type": "string",
                        "enum": ["nearest", "linear"]
                    },
                    "minFilter": {
                        "type": "string",
                        "enum": [
                            "nearest",
                            "linear",
                            "nearest-mipmap-nearest",
                            "linear-mipmap-nearest",
                            "nearest-mipmap-linear",
                            "linear-mipmap-linear"
                        ]
                    }
                },
                "minProperties": 1,
                "additionalProperties": false
            },
            "compression": {
                "type": "object",
                "properties": {
                    "format": {
                        "type": "string",
                        "enum": ["source", "webp", "ktx2"]
                    },
                    "quality": {
                        "type": "number",
                        "minimum": 0,
                        "maximum": 100
                    }
                },
                "minProperties": 1,
                "additionalProperties": false
            }
        },
        "additionalProperties": false
    });
    if require_non_empty {
        schema
            .as_object_mut()
            .expect("Texture settings schema must be an object")
            .insert("minProperties".to_string(), Value::from(1));
    }
    schema
}

fn material_texture_slot_schema() -> Value {
    json!({
        "description": "Assign a Texture Asset by id or texture info, or use null to clear the slot.",
        "oneOf": [
            { "type": "string", "minLength": 1 },
            {
                "type": "object",
                "properties": {
                    "textureAssetId": { "type": "string", "minLength": 1 },
                    "texCoord": { "type": "integer", "minimum": 0 },
                    "transform": {
                        "type": ["object", "null"],
                        "properties": {
                            "offset": { "type": "array", "items": { "type": "number" }, "minItems": 2, "maxItems": 2 },
                            "rotation": { "type": "number", "description": "Counter-clockwise radians." },
                            "scale": { "type": "array", "items": { "type": "number" }, "minItems": 2, "maxItems": 2 }
                        },
                        "additionalProperties": false
                    },
                    "scale": { "type": "number" },
                    "strength": { "type": "number", "minimum": 0, "maximum": 1 }
                },
                "required": ["textureAssetId"],
                "additionalProperties": false
            },
            { "type": "null" }
        ]
    })
}

fn material_color3_schema(hdr: bool) -> Value {
    let mut items = json!({ "type": "number", "minimum": 0 });
    if !hdr {
        items["maximum"] = json!(1);
    }
    json!({ "type": "array", "items": items, "minItems": 3, "maxItems": 3 })
}

fn material_extensions_schema() -> Value {
    let unit = json!({ "type": "number", "minimum": 0, "maximum": 1 });
    let non_negative = json!({ "type": "number", "minimum": 0 });
    let texture = material_texture_slot_schema();
    json!({
        "type": "object",
        "description": "Set one supported material extension to an object; null removes it. For toon shading and outlines use VRMC_materials_mtoon (specVersion 1.0); outline width is metres in worldCoordinates or a screen-height ratio in screenCoordinates. MToon takes precedence over an Unlit fallback. Volume requires Transmission, and Dispersion requires Volume.",
        "properties": {
            "KHR_materials_anisotropy": { "type": ["object", "null"], "properties": {
                "anisotropyStrength": unit, "anisotropyRotation": { "type": "number", "description": "Radians." }, "anisotropyTexture": texture
            }, "additionalProperties": false },
            "KHR_materials_clearcoat": { "type": ["object", "null"], "properties": {
                "clearcoatFactor": unit, "clearcoatTexture": texture,
                "clearcoatRoughnessFactor": unit, "clearcoatRoughnessTexture": texture,
                "clearcoatNormalTexture": texture
            }, "additionalProperties": false },
            "KHR_materials_dispersion": { "type": ["object", "null"], "properties": { "dispersion": non_negative }, "additionalProperties": false },
            "KHR_materials_emissive_strength": { "type": ["object", "null"], "properties": { "emissiveStrength": non_negative }, "additionalProperties": false },
            "KHR_materials_ior": { "type": ["object", "null"], "properties": { "ior": { "anyOf": [{ "const": 0 }, { "type": "number", "minimum": 1 }], "description": "0 for legacy dielectric mode, otherwise at least 1." } }, "additionalProperties": false },
            "KHR_materials_iridescence": { "type": ["object", "null"], "properties": {
                "iridescenceFactor": unit, "iridescenceTexture": texture,
                "iridescenceIor": { "type": "number", "minimum": 1 },
                "iridescenceThicknessMinimum": non_negative,
                "iridescenceThicknessMaximum": non_negative,
                "iridescenceThicknessTexture": texture
            }, "additionalProperties": false },
            "KHR_materials_sheen": { "type": ["object", "null"], "properties": {
                "sheenColorFactor": material_color3_schema(false), "sheenColorTexture": texture,
                "sheenRoughnessFactor": unit, "sheenRoughnessTexture": texture
            }, "additionalProperties": false },
            "KHR_materials_specular": { "type": ["object", "null"], "properties": {
                "specularFactor": unit, "specularTexture": texture,
                "specularColorFactor": material_color3_schema(true), "specularColorTexture": texture
            }, "additionalProperties": false },
            "KHR_materials_transmission": { "type": ["object", "null"], "properties": {
                "transmissionFactor": unit, "transmissionTexture": texture
            }, "additionalProperties": false },
            "KHR_materials_unlit": { "type": ["object", "null"], "properties": {}, "additionalProperties": false },
            "KHR_materials_volume": { "type": ["object", "null"], "properties": {
                "thicknessFactor": non_negative, "thicknessTexture": texture,
                "attenuationDistance": { "type": ["number", "null"], "exclusiveMinimum": 0 },
                "attenuationColor": material_color3_schema(false)
            }, "additionalProperties": false },
            "VRMC_materials_mtoon": { "type": ["object", "null"], "properties": {
                "specVersion": { "type": "string", "enum": ["1.0"], "description": "The stored extension always uses specVersion 1.0. For legacy MToon 0.x shading choose patch.shadingModel mtoon-0.x; omitted patches preserve or initialize the canonical 1.0 extension." },
                "transparentWithZWrite": { "type": "boolean", "description": "Write depth while alphaMode is BLEND." },
                "renderQueueOffsetNumber": { "type": "integer", "minimum": -9, "maximum": 9 },
                "shadeColorFactor": material_color3_schema(false),
                "shadeMultiplyTexture": texture,
                "shadingShiftFactor": { "type": "number", "description": "Move the boundary between light and shade." },
                "shadingShiftTexture": texture,
                "shadingToonyFactor": unit,
                "giEqualizationFactor": unit,
                "matcapFactor": material_color3_schema(false),
                "matcapTexture": texture,
                "parametricRimColorFactor": material_color3_schema(false),
                "rimMultiplyTexture": texture,
                "rimLightingMixFactor": unit,
                "parametricRimFresnelPowerFactor": non_negative,
                "parametricRimLiftFactor": { "type": "number" },
                "outlineWidthMode": { "type": "string", "enum": ["none", "worldCoordinates", "screenCoordinates"] },
                "outlineWidthFactor": { "type": "number", "minimum": 0, "description": "Metres for worldCoordinates; ratio to screen height for screenCoordinates." },
                "outlineWidthMultiplyTexture": texture,
                "outlineColorFactor": material_color3_schema(false),
                "outlineLightingMixFactor": unit,
                "uvAnimationMaskTexture": texture,
                "uvAnimationScrollXSpeedFactor": { "type": "number" },
                "uvAnimationScrollYSpeedFactor": { "type": "number" },
                "uvAnimationRotationSpeedFactor": { "type": "number" },
                "extras": { "type": ["object", "null"], "properties": {
                    "xriftVrm0CompatShade": { "type": "boolean", "description": "Compatibility flag preserved by VRM 0.x import." }
                }, "additionalProperties": false }
            }, "additionalProperties": false }
        },
        "additionalProperties": false
    })
}

/// One Terrain grass layer's override of its type's colour and blade size.
///
/// Every field is optional and absent means "follow the type"; `null` clears an
/// override that was set earlier, which is not the same as leaving it out.
fn terrain_grass_appearance_schema() -> Value {
    json!({
        "type": "object",
        "properties": {
            "baseColor": { "type": ["string", "null"], "pattern": "^#[0-9a-fA-F]{6}$" },
            "tipColor": { "type": ["string", "null"], "pattern": "^#[0-9a-fA-F]{6}$" },
            "colorVariation": { "type": ["number", "null"], "minimum": 0, "maximum": 1 },
            "heightScale": { "type": ["number", "null"], "minimum": 0.2, "maximum": 4 },
            "widthScale": { "type": ["number", "null"], "minimum": 0.2, "maximum": 4 },
            "fill": { "type": ["number", "null"], "minimum": 0, "maximum": 1 }
        },
        "additionalProperties": false
    })
}

/// The classic-r3f Custom Shader fields, shared by the create and update tools.
/// The Editor validates the same rules and answers with the reason for each
/// uniform or variant; this schema is what tells a client the shape to send.
fn custom_shader_schema(description: &str, minimum_properties: u64) -> Value {
    let wrap = json!({ "type": "string", "enum": ["repeat", "clamp-to-edge"] });
    json!({
        "type": "object",
        "description": description,
        "minProperties": minimum_properties,
        "properties": {
            "sourceModulePath": { "type": "string", "minLength": 1, "description": "A label for where the shader came from. It is never loaded or evaluated." },
            "vertexShader": { "type": "string", "description": "GLSL containing void main(), at most 524288 characters." },
            "fragmentShader": { "type": "string", "description": "GLSL containing void main(), at most 524288 characters." },
            "uniforms": {
                "type": "object",
                "description": "GLSL uniform name to its value. At most 128 uniforms. This key replaces every uniform, so send the complete object.",
                "additionalProperties": {
                    "type": "object",
                    "properties": {
                        "kind": { "type": "string", "enum": ["number", "color", "vector", "matrix", "array", "texture", "texture-3d", "texture-cube"] },
                        "value": { "type": ["number", "string", "array"], "description": "number: one number. color: #rrggbb. vector: 2 to 4 numbers. matrix: 9 numbers (mat3) or 16 numbers (mat4), column-major. array: 1 to 4096 flat numbers for float[], vecN[] or matN[]." },
                        "textureAssetId": { "type": "string", "minLength": 1, "description": "texture: an image, KTX2 or EXR Texture Asset (EXR is read as float data). texture-3d: an image Texture Asset holding the slices side by side." },
                        "slices": { "type": "integer", "minimum": 1, "maximum": 256, "description": "texture-3d only. Slices in the strip; omit for square slices (width / height)." },
                        "faces": {
                            "type": "array", "minItems": 6, "maxItems": 6,
                            "description": "texture-cube only. Six image Texture Assets of one square size, in +X, -X, +Y, -Y, +Z, -Z order.",
                            "items": { "type": "object", "properties": { "textureAssetId": { "type": "string", "minLength": 1 } }, "required": ["textureAssetId"] }
                        },
                        "colorSpace": { "type": "string", "enum": ["srgb", "linear"], "description": "Texture kinds. Default linear." },
                        "filter": { "type": "string", "enum": ["nearest", "linear"], "description": "Texture kinds. Default linear. How texels are picked inside one level of the picture; with generateMipmaps true the two closest mip levels are also blended." },
                        "generateMipmaps": { "type": "boolean", "description": "texture and texture-cube. Default false, which samples only the full-size picture. true samples through mip levels where the picture is drawn smaller than it is, so a distant or tiled surface does not shimmer: an image has the levels built on upload, a KTX2 uses the levels in its file (none: no mip filtering), and an EXR is never mip-filtered." },
                        "anisotropy": { "type": "integer", "minimum": 1, "maximum": 16, "description": "texture and texture-cube. Default 1 (off). Sharpens a surface seen at a slant, such as a floor running into the distance. Above 1 it needs generateMipmaps true and filter linear; a device uses as many samples as it supports." },
                        "wrapS": wrap.clone(),
                        "wrapT": wrap.clone(),
                        "wrapR": wrap
                    },
                    "required": ["kind"]
                }
            },
            "variants": {
                "type": "array", "minItems": 1, "maxItems": 32,
                "description": "How the shader is drawn, per mesh name. A mesh wears the first variant whose meshNameIncludes its name contains, otherwise the variant without meshNameIncludes. This key replaces every variant, so send the complete array.",
                "items": {
                    "type": "object",
                    "properties": {
                        "name": { "type": "string", "minLength": 1, "maxLength": 80 },
                        "meshNameIncludes": { "type": "string", "minLength": 1, "maxLength": 80, "description": "Case-insensitive part of an Object3D name. Omit on the fallback variant." },
                        "defines": { "type": "object", "additionalProperties": { "type": "string" }, "description": "GLSL #define names to values. At most 32." },
                        "side": { "type": "string", "enum": ["front", "back", "double"] },
                        "transparent": { "type": "boolean", "description": "Draw in the transparent pass, after opaque surfaces and back to front." },
                        "depthWrite": { "type": "boolean" },
                        "blending": { "type": "string", "enum": ["normal", "additive", "multiply", "subtractive"], "description": "Default normal. It does not set transparent: a glow is transparent true, depthWrite false, blending additive." },
                        "frustumCulled": { "type": "boolean", "description": "Default true. false keeps the meshes wearing this variant drawn even when their own bounds are off screen, for a vertex shader that moves them elsewhere." }
                    },
                    "required": ["name", "defines", "side", "transparent", "depthWrite"]
                }
            },
            "animatedTimeUniform": { "type": "string", "description": "A number uniform that receives the elapsed seconds every frame. Uniforms declared with a time name such as uTime are found without it." },
            "vertexShaderAssetId": { "type": "string", "minLength": 1, "description": "A vertex Shader Asset the GLSL is read from." },
            "fragmentShaderAssetId": { "type": "string", "minLength": 1, "description": "A fragment Shader Asset the GLSL is read from." },
            "sourceModelAssetId": { "type": "string", "minLength": 1, "description": "A Model Asset the Material preview draws on." }
        }
    })
}

fn material_patch_schema() -> Value {
    json!({
    "type": "object",
    "description": "Material properties. Canonical glTF fields are accepted; the listed aliases assign imported Texture Assets directly.",
    "properties": {
        "shadingModel": { "type": "string", "enum": ["standard", "mtoon-0.x", "mtoon-1.0"], "description": "Change the builtin shading model while retaining each Material's color and texture coordinates. Standard keeps MToon-only settings for a later switch back." },
        "baseColor": material_texture_slot_schema(),
        "vertexColors": { "type": "boolean", "description": "Multiply the model's vertex colors into Diffuse. Models without colors are unchanged." },
        "opacityTexture": material_texture_slot_schema(),
        "opacityChannel": { "type": "string", "enum": ["r", "g", "b", "a"], "description": "Opacity map component (default a). Set alphaMode to BLEND or MASK, then inspect the assigned model. Use doubleSided for back faces." },
        "baseColorTexture": material_texture_slot_schema(),
        "metallicRoughness": material_texture_slot_schema(),
        "metallicRoughnessTexture": material_texture_slot_schema(),
        "normal": material_texture_slot_schema(),
        "occlusion": material_texture_slot_schema(),
        "emissive": material_texture_slot_schema(),
        "pbrMetallicRoughness": {
            "type": "object",
            "properties": {
                "baseColorFactor": { "type": "array", "items": { "type": "number", "minimum": 0, "maximum": 1 }, "minItems": 4, "maxItems": 4 },
                "metallicFactor": { "type": "number", "minimum": 0, "maximum": 1 },
                "roughnessFactor": { "type": "number", "minimum": 0, "maximum": 1 },
                "baseColorTexture": material_texture_slot_schema(),
                "metallicRoughnessTexture": material_texture_slot_schema()
            },
            "minProperties": 1,
            "additionalProperties": false
        },
        "normalTexture": material_texture_slot_schema(),
        "occlusionTexture": material_texture_slot_schema(),
        "emissiveTexture": material_texture_slot_schema(),
        "emissiveFactor": material_color3_schema(false),
        "alphaMode": { "type": "string", "enum": ["OPAQUE", "MASK", "BLEND"] },
        "alphaCutoff": { "type": "number", "minimum": 0 },
        "doubleSided": { "type": "boolean" },
        "blending": { "type": "string", "enum": ["normal", "additive", "multiply", "subtractive"] },
        "depthWrite": { "type": "string", "enum": ["auto", "on", "off"] },
        "alphaToCoverage": { "type": "boolean" },
        "extensions": material_extensions_schema(),
        "color": { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" },
        "opacity": { "type": "number", "minimum": 0, "maximum": 1 },
        "metalness": { "type": "number", "minimum": 0, "maximum": 1 },
        "roughness": { "type": "number", "minimum": 0, "maximum": 1 },
        "baseColorTextureId": { "type": ["string", "null"] },
        "normalTextureId": { "type": ["string", "null"] },
        "occlusionTextureId": { "type": ["string", "null"] },
        "metallicRoughnessTextureId": { "type": ["string", "null"] },
        "emissiveTextureId": { "type": ["string", "null"] }
    },
    "minProperties": 1,
    "additionalProperties": false
})
}

pub(crate) fn tool_definitions() -> Value {
    json!([
        {
            "name": "save_scene",
            "description": "Flush the Editor autosave for the current Scene. Returns the saved revision and fingerprint only after the exact current documents reach disk. A concurrent edit fails rather than certifying an older save.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string" }, "sceneId": { "type": "string" }
            }, "required": ["projectId", "sceneId"], "additionalProperties": false }
        },
        {
            "name": "list_projects",
            "description": "List the projects in the Studio Library with path, kind, format, title, last upload and which one is open. Call it before open_project, and to learn whether anything is open at all: while nothing is open, every editing tool answers EDITOR_UNAVAILABLE. Only Visual projects (editable: true) can be opened here; Classic projects are code projects and stay outside MCP. Needs no open project.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "list_starter_templates",
            "description": "List the starter templates create_project accepts, per kind (world or item), with the default marked. Choose blank for a world you will build from the blueprint; xrift-official is a furnished sample for studying the official components. Needs no open project.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "create_project",
            "description": "Create a new Visual project from a starter template in the Studio Library and open it in the Editor, so the next call can be get_editor_context. name becomes the project folder and the initial title; pick a distinct one, an existing name is refused with PROJECT_EXISTS (use open_project instead). kind defaults to world, templateId to the kind's default starter. Any project already open is saved and closed first. After this, begin_world_authoring records the blueprint; update_project_metadata replaces the starter title and description before publishing.",
            "inputSchema": { "type": "object", "properties": {
                "name": { "type": "string", "minLength": 1, "maxLength": 80 },
                "kind": { "type": "string", "enum": ["world", "item"] },
                "templateId": { "type": "string", "minLength": 1 }
            }, "required": ["name"], "additionalProperties": false }
        },
        {
            "name": "open_project",
            "description": "Open a Visual project from the Library in the Editor by path (preferred) or name, saving and closing any project that is open. Returns projectId and sceneId; still call get_editor_context for the revision before writing. Classic projects answer PROJECT_NOT_EDITABLE. Resume authoring with get_world_authoring.",
            "inputSchema": { "type": "object", "properties": {
                "path": { "type": "string", "minLength": 1 },
                "name": { "type": "string", "minLength": 1 }
            }, "additionalProperties": false }
        },
        {
            "name": "close_project",
            "description": "Save the open project and return to the Library. Rarely needed: create_project and open_project close the current project themselves. Answers EDITOR_BUSY when the save fails, in which case the person must look at Studio.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "duplicate_project",
            "description": "Copy a Library project (Visual or Classic) into a new folder under the projects root, as an unpublished, independent project: the copy gets a new projectId, the publication record is dropped, and publishing it never overwrites the original's world. Use it to branch a world before a risky change or to start a new world from a finished one; use create_project for a fresh starter instead. Target by path (preferred) or name from list_projects; newName becomes the folder (a plain folder name, no path separators) and must not exist yet (PROJECT_EXISTS). title replaces the Visual title, otherwise the original title stays. The copy is not opened: call open_project with the returned path. Needs no open project.",
            "inputSchema": { "type": "object", "properties": {
                "path": { "type": "string", "minLength": 1 },
                "name": { "type": "string", "minLength": 1 },
                "newName": { "type": "string", "minLength": 1, "maxLength": 80 },
                "title": { "type": "string", "minLength": 1 }
            }, "required": ["newName"], "additionalProperties": false }
        },
        {
            "name": "export_project",
            "description": "Write a Library project (Visual or Classic) to one zip archive so it can be handed to another person or machine and taken in with import_project. The archive lands in the Library's own cache folder (.cache/exports under the projects root) and the returned archivePath says where; this tool takes no destination, because an arbitrary path would let a client overwrite files outside the Library. Ask the person to move or send the file from there. The archive carries the project folder without node_modules, .git, dist, caches or the publication record; a Classic project therefore needs its dependencies installed after import. Target by path (preferred) or name from list_projects. Needs no open project; the open project is not saved first, so call close_project or save before exporting the project that is open.",
            "inputSchema": { "type": "object", "properties": {
                "path": { "type": "string", "minLength": 1 },
                "name": { "type": "string", "minLength": 1 }
            }, "additionalProperties": false }
        },
        {
            "name": "import_project",
            "description": "Take a project into the Library as a new, unpublished project, from one of two sources: archivePath, a zip made by export_project (or any zip whose top level, or single top-level folder, holds xrift-studio.project.json or xrift.json); or repositoryUrl, an HTTPS or git SSH URL of a repository with that file at its root, cloned shallowly by the machine's git (a private repository works only when that git can authenticate) and kept without its history, a fork of the content. Give exactly one of the two. name becomes the folder; when omitted the archive's folder name or the repository name is used, and an existing name answers PROJECT_EXISTS rather than merging. The import is not opened: call open_project with the returned path (Classic projects stay outside MCP and need their dependencies installed). Needs no open project.",
            "inputSchema": { "type": "object", "properties": {
                "archivePath": { "type": "string", "minLength": 1 },
                "repositoryUrl": { "type": "string", "minLength": 1 },
                "name": { "type": "string", "minLength": 1, "maxLength": 80 }
            }, "additionalProperties": false }
        },
        {
            "name": "get_account",
            "description": "Report whether Studio is signed in to XRift and as whom. Publishing requires a signed-in account; no credential ever crosses this boundary. Needs no open project.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "reload_xrift_items",
            "description": "Retry loading placed XRift Items using Studio's current account. Does not modify the Scene or return credentials. Inspect the Scene afterward; this response does not prove loading succeeded.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "get_chatgpt_connection",
            "description": "Read Studio's ChatGPT connection: signedIn, planUsageEnabled, connecting, restoring and the last connection error. No credentials are returned. Poll after connect_chatgpt or startup restore; only signedIn with planUsageEnabled and connecting=false and restoring=false permits inference. Independent of XRift sign-in.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "connect_chatgpt",
            "description": "Start ChatGPT authorization in the person's system browser and return immediately. The person completes authorization; poll get_chatgpt_connection for completion or error. Idempotent while connecting. Renewable credentials stay in the OS secure store for startup restore and are never returned to MCP or saved in projects. Does not require an open project.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "disconnect_chatgpt",
            "description": "Disconnect Studio's ChatGPT session, remove its OS secure-store credentials and revoke its refresh token. Refuses while authorization, restoration or inference is running. Returns the connection summary without credentials; a remote revocation error does not restore the local session.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "list_chatgpt_models",
            "description": "List model slugs, display names, supportedReasoningEfforts and defaultReasoningEffort available to Studio's connected ChatGPT account. Requires planUsageEnabled. Choose a returned slug for generate_chatgpt_world instead of inventing one. An empty supportedReasoningEfforts list or null defaultReasoningEffort means that metadata is unavailable. Set reasoningEffort only to a value supported by the selected model. This result is reused briefly for omitted reasoningEffort: low when supported, otherwise the supported catalog default. With no current metadata, Studio uses the API default without an extra catalog request.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "get_modeling_tools",
            "description": "Detect installed local modeling tools. Reports whether Blender is available without opening its UI or changing a project. When available, create_blender_model can build geometry and import its actual GLB into Assets. Studio does not require a Blender plugin.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "create_blender_model",
            "description": "Use installed Blender to create a finished custom Model from structured primitives, indexed meshes, curved tubes or revolved profiles with PBR colors and UVs, then import the real GLB into Assets. Prefer finished models for furniture and props; use Scene primitives for an explicitly requested replaceable blockout or simple surfaces. Requires get_modeling_tools Blender availability and a fresh get_editor_context in Edit. Positions are Studio Y-up metres, rotations Euler XYZ degrees; primitive scale gives dimensions, mesh/tube/lathe scale multiplies local geometry. tube vertices are 2-128 ordered centreline points, bevel is tube radius, faces=null. lathe vertices are an ordered [radius,height,0] profile revolved around Y, faces=null. No Python source, external files or download URLs. Existing Blender scenes are preserved. During an explicit world-authoring run, native file generation acquires one cumulative write slot before starting; failed generation still consumes that attempt and closes its pending slot. A stopped or exhausted run refuses before producing files. Returns modelAssetId; inspect get_model_asset and use place_asset to place it.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string", "minLength": 1 },
                "sceneId": { "type": "string", "minLength": 1 },
                "expectedRevision": { "type": "integer", "minimum": 0 },
                "model": crate::blender_modeling::blender_model_schema()
            }, "required": ["projectId", "sceneId", "expectedRevision", "model"], "additionalProperties": false }
        },
        {
            "name": "open_chatgpt_panel",
            "description": "Show the ChatGPT tab in the open World's Editor. Keeps the Scene and drafts. Use when the person needs to review connection, model or generation settings. Item projects cannot open this tab.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "generate_chatgpt_world",
            "description": "Plan or edit a World with the Pi Coding Agent SDK using Studio's connected ChatGPT account and usage allowance. Pi reads live Scene data and calls official Studio editing, validation, saving and capture tools; errors feed back into the same agent loop. Requires a World in Edit and current projectId, sceneId, expectedRevision and an account model slug. Optional reasoningEffort must be supported by the model. Asset options and attachments are passed to Pi. mode=plan is read-only and returns a reviewable plan; apply_chatgpt_plan executes only against the unchanged Scene. mode=goal continues toward the original objective in one Pi session. Official tools are registered directly; Pi tool_search and codemode discover and compose operations. Independent reads may run concurrently, while writes retain revision checks. There are no fixed specialist sessions or Studio turn, call-count or overall run-time budgets. Completion requires the saved current Scene, valid Project Health, a current rendered image and explicit satisfied criteria. Cancellation stops new tools and drains admitted work, preserving partial results and manual edits. target=new saves the source and edits a separate World. An active explicit MCP authoring run must first be completed or cancelled. Returns generationId immediately; poll get_chatgpt_generation. Never publishes.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string", "minLength": 1 },
                "sceneId": { "type": "string", "minLength": 1 },
                "expectedRevision": { "type": "integer", "minimum": 0 },
                "model": { "type": "string", "minLength": 1, "maxLength": 128 },
                "sessionId": { "type": "string", "minLength": 1, "description": "Continue a chat returned by list_chatgpt_sessions for this project and Scene. Omit to use the active chat, or create one if none exists." },
                "attachedEntityIds": { "type": "array", "items": { "type": "string", "minLength": 1, "maxLength": 160 }, "uniqueItems": true, "maxItems": 100, "description": "Existing Entity roots to attach as editing targets in target=current. The latest roots and all descendants are prioritized ahead of surrounding Scene context within the input budget. Never copies or duplicates the Entities. The job records attached names. Not supported for target=new." },
                "attachedMaterialIds": { "type": "array", "items": { "type": "string", "minLength": 1, "maxLength": 160 }, "uniqueItems": true, "maxItems": 16, "description": "Ready Material Asset IDs to attach as editing targets in target=current. Their current properties are prioritized in the AI context; material-update edits the Material itself while preserving its references. Not supported for target=new." },
                "reasoningEffort": { "type": "string", "enum": ["none", "minimal", "low", "medium", "high", "xhigh", "max"], "description": "Choose a value from the selected model's supportedReasoningEfforts. Omit to prefer low using recent list_chatgpt_models metadata, then the supported catalog default. Without current metadata, use the API default. Do not infer support from the model name." },
                "prompt": { "type": "string", "minLength": 1, "maxLength": 2000 },
                "target": { "type": "string", "enum": ["current", "new"], "default": "current" },
                "mode": { "type": "string", "enum": ["build", "plan", "goal"], "default": "build" },
                "options": { "type": "object", "properties": { "models": { "type": "boolean" }, "materials": { "type": "boolean" }, "audio": { "type": "boolean" }, "modelSource": { "type": "string", "enum": ["auto", "blender", "store"] } }, "required": ["models", "materials", "audio"], "additionalProperties": false }
            }, "required": ["projectId", "sceneId", "expectedRevision", "model", "prompt"], "additionalProperties": false }
        },
        {
            "name": "get_chatgpt_generation",
            "description": "Read a generationId returned by generate_chatgpt_world. Reports running, planned, completed, cancelled or failed, its public plan and any error. progress includes phase, message, completed, total, recentEvents and projectId so the client can show actual execution results. A planned job has not changed the Scene or project files. Public history persists locally in up to 20 chats with 30 requests each. Unapplied plans and Revert checkpoints are valid only while Studio remains open. Inspect actual saved results with get_editor_context and capture_scene_view.",
            "inputSchema": { "type": "object", "properties": { "generationId": { "type": "string", "minLength": 1 } }, "required": ["generationId"], "additionalProperties": false }
        },
        {
            "name": "apply_chatgpt_plan",
            "description": "Execute an already generated ChatGPT plan once, preserving its stored model, reasoning selection, options and target. Supply a fresh get_editor_context snapshot for the same source project and Scene; refuses stale revisions. If a planned target changed, preserve human edits and generate a fresh plan with status planned for review instead of applying it automatically. Call apply_chatgpt_plan again only after reviewing that replacement plan. Returns generationId and running immediately. Poll get_chatgpt_generation for sequential edits, saves, planned or completion. Saved partial results remain on failure or cancellation. Never publishes.",
            "inputSchema": { "type": "object", "properties": {
                "generationId": { "type": "string", "minLength": 1 },
                "projectId": { "type": "string", "minLength": 1 },
                "sceneId": { "type": "string", "minLength": 1 },
                "expectedRevision": { "type": "integer", "minimum": 0 }
            }, "required": ["generationId", "projectId", "sceneId", "expectedRevision"], "additionalProperties": false }
        },
        {
            "name": "answer_chatgpt_questions",
            "description": "Answer all clarification pages from a planned ChatGPT job. Supply each zero-based questionIndex once and its selected choice text or the author's free-text answer. Requires the same project and Scene and a fresh revision. Resumes the same Pi conversation and request with its attached Entities, model, mode, saved progress and usage. Questions may arise before work or after explicitly saving partial work. Routine implementation and validation need no approval. Plan mode remains read-only; build/goal continue in the actual target World without creating another World for each answer. No additional Scene edits happen while answers are incomplete. Poll get_chatgpt_generation after submission.",
            "inputSchema": { "type": "object", "properties": {
                "generationId": { "type": "string", "minLength": 1 },
                "projectId": { "type": "string", "minLength": 1 }, "sceneId": { "type": "string", "minLength": 1 }, "expectedRevision": { "type": "integer", "minimum": 0 },
                "answers": { "type": "array", "minItems": 1, "maxItems": 3, "items": { "type": "object", "properties": { "questionIndex": { "type": "integer", "minimum": 0, "maximum": 2 }, "answer": { "type": "string", "minLength": 1, "maxLength": 500 } }, "required": ["questionIndex", "answer"], "additionalProperties": false } }
            }, "required": ["generationId", "projectId", "sceneId", "expectedRevision", "answers"], "additionalProperties": false }
        },
        {
            "name": "cancel_chatgpt_generation",
            "description": "End pending clarification, discard a read-only Plan, or request cancellation of a running Pi job by generationId. Does not undo Entities or assets already applied and saved. Cancellation may finish after an active step; poll get_chatgpt_generation for the final cancelled, completed or failed status. Returns whether cancellation was requested and never returns credentials.",
            "inputSchema": { "type": "object", "properties": { "generationId": { "type": "string", "minLength": 1 } }, "required": ["generationId"], "additionalProperties": false }
        },
        {
            "name": "list_chatgpt_sessions",
            "description": "List saved production chats for the currently open project and Scene, with titles, timestamps and request counts. History contains public requests and results, never authentication credentials.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "get_chatgpt_session",
            "description": "Read a production chat and its copyable public transcript for the currently open project and Scene. Pass sessionId to generate_chatgpt_world to continue it using recent conversation and the current Scene.",
            "inputSchema": { "type": "object", "properties": { "sessionId": { "type": "string", "minLength": 1 } }, "required": ["sessionId"], "additionalProperties": false }
        },
        {
            "name": "manage_chatgpt_session",
            "description": "Create, select, rename or delete a chat for the currently open project and Scene. Delete removes only local chat history, preserving Scene content. Requires fresh editor context; unavailable during generation.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string", "minLength": 1 }, "sceneId": { "type": "string", "minLength": 1 }, "expectedRevision": { "type": "integer", "minimum": 0 },
                "action": { "type": "string", "enum": ["create", "select", "rename", "delete"] }, "sessionId": { "type": "string", "minLength": 1 }, "title": { "type": "string", "minLength": 1, "maxLength": 80 }
            }, "required": ["projectId", "sceneId", "expectedRevision", "action"], "additionalProperties": false }
        },
        {
            "name": "revert_chatgpt_generation",
            "description": "Restore and save the Scene and asset manifest from before one completed or stopped request. Requires revertAvailable, the same project and Scene and an unchanged result. Refuses when later manual or AI edits would be overwritten. Checkpoints are in memory only and expire on restart. Downloaded files and chat history remain.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string", "minLength": 1 }, "sceneId": { "type": "string", "minLength": 1 }, "expectedRevision": { "type": "integer", "minimum": 0 }, "generationId": { "type": "string", "minLength": 1 }
            }, "required": ["projectId", "sceneId", "expectedRevision", "generationId"], "additionalProperties": false }
        },
        {
            "name": "login",
            "description": "Start XRift sign-in from Studio: the person's browser opens the XRift login page and the credential stays inside Studio. Returns immediately with started: true; poll get_account until signedIn is true, and tell the person to finish the login in the browser. Already signed in answers started: false. Needs no open project.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "get_publish_readiness",
            "description": "Save the open project and report what still blocks publishing: requirements (metadata not left as the starter's, a project thumbnail, a signed-in account, no blocking compiler diagnostics), the update target when the project was published before, blocking and warning diagnostics with entityId/assetId, and nextActions naming the tool that clears each unmet requirement. Call it before publish_project and after fixing anything it named. With verifyBuild: true it also runs everything publish_project runs before the upload (convert, install packages, the official check and its strict TypeScript build) and adds a build requirement plus buildCheck: passed, summary, scriptTypeErrors (assetId, scriptName, sourcePath, line, column, code, message) and output when another step failed. That takes minutes, needs no sign-in and never uploads. Play only transpiles Scripts, so a Script that runs in Play can still stop publishing: use verifyBuild after Script changes before reporting a world as ready to publish. Changes no scene content.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string", "minLength": 1 },
                "sceneId": { "type": "string", "minLength": 1 },
                "verifyBuild": { "type": "boolean", "description": "Default false. true also builds the project the way publish_project does, without uploading." }
            }, "required": ["projectId", "sceneId"], "additionalProperties": false }
        },
        {
            "name": "publish_project",
            "description": "Publish the open project to XRift: save, compile, run the official check, and upload, then record the result in the project. Only call it when the person asked for the world to be published; publishing is public and cannot be undone from here. Runs get_publish_readiness first and refuses with PUBLISH_NOT_READY (carrying requirements and nextActions) when anything is missing. Updates the existing world or item when the project was published before. Can take several minutes; other tools answer EDITOR_BUSY meanwhile. Returns remoteId, url when XRift returned one, versionNumber and progress. Report the URL or remoteId to the person.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string", "minLength": 1 },
                "sceneId": { "type": "string", "minLength": 1 }
            }, "required": ["projectId", "sceneId"], "additionalProperties": false }
        },
        {
            "name": "get_world_authoring_guide",
            "description": "Read the shared production contract and concise route/design directories (overview, default), or load only the needed topic. Routes: r3f for editable static source via apply_r3f_scene, assets for reuse and targeted discovery, blender for complex bespoke geometry. Design: spatial-ui for VR/WebGL card layout, readable typography and a complete reusable source example; environment for Skybox, IBL, lighting and rendering cost; model-quality for judging a Model against references and real captures and fixing its largest visible defects first; refinement for improving existing models, behavior or guidance by reproducing the defect, fixing its cause and comparing baseline and revised versions under the same conditions. Use spatial-ui for tutorials, exhibitions, signs or menus, environment when composing surroundings, model-quality when a focal Model must hold up or an existing Model's look is being improved, and refinement whenever existing work must get better. Do not load every topic before making progress. Read-only, needs an open Editor but no project/scene scope arguments.",
            "inputSchema": { "type": "object", "properties": {
                "topic": { "type": "string", "enum": ["overview", "r3f", "assets", "blender", "spatial-ui", "environment", "model-quality", "refinement"] }
            }, "additionalProperties": false }
        },
        {
            "name": "apply_r3f_scene",
            "description": "Create or revise a coherent editable static R3F composition in one saved authoring write. Read get_world_authoring_guide(topic:r3f) for the exact supported syntax. Supply complete source, a public name and fresh Editor scope/revision. Omit entityId or use null for a new root; the result returns its entityId. To revise it, first read get_entity_components for that root's latest complete r3fAuthoring.source, preserve unchanged parts/stable names/keys and send the exact root entityId. Never target generated children, duplicate a root to update it, or guess missing source. The shared compiler rejects unsupported syntax without executing arbitrary JavaScript. Updates preserve manual edits or return a conflict. Capture and inspect the saved result before claiming completion.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string", "minLength": 1 },
                "sceneId": { "type": "string", "minLength": 1 },
                "expectedRevision": { "type": "integer", "minimum": 0 },
                "name": { "type": "string", "minLength": 1, "maxLength": 80 },
                "source": { "type": "string", "minLength": 1, "maxLength": 48000, "description": "Complete static TSX; additionally limited to 48000 UTF-8 bytes by the compiler." },
                "entityId": { "type": ["string", "null"], "minLength": 1 }
            }, "required": ["projectId", "sceneId", "expectedRevision", "name", "source"], "additionalProperties": false }
        },
        {
            "name": "begin_world_authoring",
            "description": "Save a blueprint and unique completion criteria in the open world project before substantial authoring. An explicit run has cumulative finite write, inspection-pass, no-progress and consecutive-failure budgets, plus an optional elapsed-time budget; optional budget narrows or sets them. Host-observed writes count once before dispatch, including failed attempts. Studio cannot observe an external client's model-call count and does not invent it. Read/capture tools stay available after a limit; further authoring writes stop. Defaults: 256 writes, 8 inspection passes, 3 no-progress, 3 consecutive failures, no elapsed-time limit (maxElapsedMs: null). An explicit or legacy elapsed-limit is not an account rate limit and waiting never clears it. Never restart or replace a run merely to evade its budget. Small direct edits need no authoring run. If a goal already exists, get_world_authoring resumes it. Record the requested visitor use, functional components, circulation, and visible completion criteria. Returns worldComponents and current evidence. Capture spawn and iso, inspect actual usage viewpoints, and report untested runtime behavior honestly.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string" }, "sceneId": { "type": "string" },
                "blueprint": { "type": "string", "minLength": 1, "maxLength": 20000 },
                "replaceExisting": { "type": "boolean", "description": "Start a new goal or revise the blueprint. Explicit true replaces the current criteria and clears reviews; previous state remains in the journal." },
                "budget": { "type": "object", "properties": {
                    "maxWrites": { "type": "integer", "minimum": 1, "maximum": 4096 },
                    "maxPasses": { "type": "integer", "minimum": 1, "maximum": 32 },
                    "maxNoProgress": { "type": "integer", "minimum": 1, "maximum": 6 },
                    "maxConsecutiveFailures": { "type": "integer", "minimum": 1, "maximum": 6 },
                    "maxElapsedMs": { "type": ["integer", "null"], "minimum": 1000, "maximum": 3600000, "description": "Optional wall-clock limit in milliseconds. Defaults to null (no elapsed-time limit)." }
                }, "additionalProperties": false },
                "criteria": { "type": "array", "minItems": 1, "maxItems": 100, "uniqueItems": true, "items": { "type": "string", "minLength": 1, "maxLength": 1000 } }
            }, "required": ["projectId", "sceneId", "blueprint", "criteria"], "additionalProperties": false }
        },
        {
            "name": "get_world_authoring",
            "description": "Resume persistent world authoring: returns the blueprint, fixed budgets, cumulative counters, bounded typed journal, terminalReason, writeAdmission, canComplete, blocking reasons, capture IDs, reviews, nextActions and worldComponents. Latest saved fingerprint, current spawn/iso images and successful current criterion reviews are all required for completion. Dirty or pending saves cannot complete. Scene changes, recaptures and cancellation invalidate old evidence across reconnects. Follow nextActions; the client judges actual images and functional evidence, Studio checks freshness. Component presence or an Edit placeholder does not prove live runtime behavior.",
            "inputSchema": { "type": "object", "properties": { "projectId": { "type": "string" }, "sceneId": { "type": "string" } }, "required": ["projectId", "sceneId"], "additionalProperties": false }
        },
        {
            "name": "review_world_authoring",
            "description": "Record the LLM's verdict for one exact completion criterion after viewing both current captures. Supply both capture IDs and concrete observations (plus metrics when relevant). A failed criterion needs edits and new captures. This does not automatically judge image quality.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string" }, "sceneId": { "type": "string" },
                "criterion": { "type": "string" }, "passed": { "type": "boolean" }, "reason": { "type": "string", "minLength": 1, "maxLength": 5000 },
                "captureIds": { "type": "array", "minItems": 2, "maxItems": 2, "uniqueItems": true, "items": { "type": "string" } }
            }, "required": ["projectId", "sceneId", "criterion", "passed", "reason", "captureIds"], "additionalProperties": false }
        },
        {
            "name": "complete_world_authoring",
            "description": "Save and check completion against the exact latest Scene fingerprint, both current saved capture images and successful current reviews of every criterion. Returns completionAccepted=false plus canComplete/reasons/nextActions while saving, a writer is pending, images are stale or criteria are unconfirmed. A final allowed pass may complete after a budget limit if all evidence is current. A cancelled run cannot complete. This never publishes or approves Scripts.",
            "inputSchema": { "type": "object", "properties": { "projectId": { "type": "string" }, "sceneId": { "type": "string" } }, "required": ["projectId", "sceneId"], "additionalProperties": false }
        },
        {
            "name": "cancel_world_authoring",
            "description": "Stop an explicit world-authoring run, close admission for later authoring writes and invalidate all capture/review completion evidence. Keeps Scene edits, Assets and saved files. Read, diagnostics and captures remain available. Async operations already started may finish their owned cleanup; fresh writes require an explicitly requested new blueprint, never an automatic budget reset.",
            "inputSchema": { "type": "object", "properties": { "projectId": { "type": "string" }, "sceneId": { "type": "string" } }, "required": ["projectId", "sceneId"], "additionalProperties": false }
        },
        {
            "name": "get_editor_context",
            "description": "Read the currently open XRift Studio project, scene, selection, mode, save state, revision, and JSON-safe Script runtime diagnostics. Call this before a write and after Play changes. prefabs lists the project's Prefabs with prefabAssetId, name, the sourceEntityId to edit in this Scene (null when the original is elsewhere or deleted) and instanceCount; place one of them before building a repeated object again. customShaderErrors lists the Materials whose current Custom Shader failed to compile in the Scene View, in Edit or Play, with materialAssetId, materialName, issueCount and the first compiler message; it includes failures nobody asked about, found when a mesh was drawn. Read get_custom_shader for the full logs.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "get_project_health",
            "description": "Read-only document checks before Play or Compile: runs existing Project, Scene and Asset schema validators, counts authoring data and flags near-zero Transform scales. Returns issues and available repair tool names. Fix reported issues and run again, then use Play/Compile and the normal Publish checks. A ready result does not verify asset files, runtime behavior or publication readiness. Use get_editor_context for revision and runtime diagnostics.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "analyze_performance",
            "description": "Read-only authoring counts for Entity, Light, Rigid Body, Texture and Model, compared with heuristic budgets. Use to locate count growth, then inspect assets and test Play on target devices. Includes disabled and unused authoring data and counts each placed Prefab copy with its expanded content (prefabExpansion); does not include Script-generated objects, measure triangles, memory or FPS, or guarantee performance. Use get_project_health for document validation. Never block Publish based on these estimates.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "get_scripting_capabilities",
            "description": "Read the Script authoring workflow; xrift:script lifecycle, Asset, targeted Material, and Particle runtime APIs; persistent authoring tools; and the explicit sandboxed:false, trustGate:false execution boundary.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "analyze_component_code",
            "description": "Analyze React Three Fiber (R3F) component source and return an import plan describing the Entities, Components, and Asset dependencies it would create. Read-only; pass the returned plan to apply_component_code_import_plan to commit it to the Scene.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "source": { "type": "string", "minLength": 1 }
                },
                "required": ["source"],
                "additionalProperties": false
            }
        },
        {
            "name": "apply_component_code_import_plan",
            "description": "Apply a plan returned by analyze_component_code by creating the Entities and Components it describes in the current Scene. Pass assetIdBySourcePath to reuse already-imported Assets for the plan's model dependencies instead of re-importing them.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "plan": {
                        "type": "object",
                        "properties": {
                            "nodes": { "type": "array" }
                        },
                        "required": ["nodes"]
                    },
                    "assetIdBySourcePath": {
                        "type": "object",
                        "additionalProperties": { "type": "string", "minLength": 1 }
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "plan"],
                "additionalProperties": false
            }
        },
        {
            "name": "list_assets",
            "description": "List assets in the open XRift Studio project and whether each asset can be placed in the scene. Prefab Assets report kind prefab, and kind: \"prefab\" filters them.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "query": { "type": "string" },
                    "kind": { "type": "string" }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "update_project_metadata",
            "description": "Persist the visual project's publish title and description through Editor history and autosave.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "patch": {
                        "type": "object",
                        "properties": {
                            "title": { "type": "string" },
                            "description": { "type": "string" }
                        },
                        "minProperties": 1,
                        "additionalProperties": false
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "patch"],
                "additionalProperties": false
            }
        },
        {
            "name": "create_asset_folder",
            "description": "Create an empty Asset Library folder, optionally under an existing folder.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "name": { "type": "string", "minLength": 1, "maxLength": 100 },
                    "parentId": { "type": ["string", "null"], "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "name"],
                "additionalProperties": false
            }
        },
        {
            "name": "rename_asset",
            "description": "Rename a user Asset in the Asset Library.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string", "minLength": 1 },
                    "name": { "type": "string", "minLength": 1, "maxLength": 100 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "name"],
                "additionalProperties": false
            }
        },
        {
            "name": "rename_asset_folder",
            "description": "Rename an Asset Library folder.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "folderId": { "type": "string", "minLength": 1 },
                    "name": { "type": "string", "minLength": 1, "maxLength": 100 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "folderId", "name"],
                "additionalProperties": false
            }
        },
        {
            "name": "move_asset",
            "description": "Move a user Asset to an existing Asset Library folder or the project root by passing folderId:null.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string", "minLength": 1 },
                    "folderId": { "type": ["string", "null"], "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "folderId"],
                "additionalProperties": false
            }
        },
        {
            "name": "move_asset_folder",
            "description": "Move an Asset Library folder to an existing parent folder or the project root by passing parentId:null. Cycles and duplicate sibling names are rejected.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "folderId": { "type": "string", "minLength": 1 },
                    "parentId": { "type": ["string", "null"], "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "folderId", "parentId"],
                "additionalProperties": false
            }
        },
        {
            "name": "detach_asset_references",
            "description": "Unlink references to an Asset so it can be deleted. Slots are emptied and Components that cannot exist without the Asset (Geometry, Particle emitter, Prefab instance) are removed; Entities are kept. Pass ownerId to unlink one owner only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string", "minLength": 1 },
                    "ownerId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "delete_asset",
            "description": "Delete an unreferenced user Asset. Built-in Assets are protected, and a referenced Asset is rejected with its reference details unless detachReferences unlinks them first.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string", "minLength": 1 },
                    "detachReferences": { "type": "boolean" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "delete_asset_folder",
            "description": "Delete an empty Asset Library folder. Non-empty folders are protected and return their contents in the rejection details.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "folderId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "folderId"],
                "additionalProperties": false
            }
        },
        {
            "name": "bake_mesh_collider",
            "description": "Decimate only the collision geometry for an imported Model mesh node, preserving its visible mesh. First use set_mesh_collision add if it has no Mesh Collider, then get_entity_components for componentId. ratio is the fraction of triangles to retain (0 < ratio < 1). Inspect the returned triangle counts and test walking; simplification is approximate. update_component with collisionModelAssetId:null restores the original collision geometry. Whole unexpanded Models and primitives are not supported; select an expanded mesh node.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "ratio": { "type": "number", "exclusiveMinimum": 0, "exclusiveMaximum": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "componentId", "ratio"],
                "additionalProperties": false
            }
        },
        {
            "name": "get_light_bake",
            "description": "Read the Scene's light bake state: which meshes are bake targets (and which look movable), how each Light is handled (realtime or baked), the bake settings, and whether a lightmap exists and still matches the Scene (none, current, or stale). Call this before set_light_bake_targets or bake_lighting to see what will be baked.",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": false
            }
        },
        {
            "name": "set_light_bake_targets",
            "description": "Mark meshes as light bake targets or remove them. A target casts baked shadows, bounces light and receives the lightmap, so choose geometry that never moves: floors, walls, buildings, fixed furniture. Pass entityIds, or selectStatic:true to mark every mesh that has no physics, Script, wind or animation. Avatars, doors and anything a trigger moves must stay out, because baked shading stays where the object was. This only changes the selection; run bake_lighting afterward to produce the lightmap. Unlit, MToon and custom-shader meshes still cast shadows as targets but do not display the lightmap.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityIds": { "type": "array", "items": { "type": "string", "minLength": 1 }, "minItems": 1, "maxItems": 2000 },
                    "selectStatic": { "type": "boolean" },
                    "enabled": { "type": "boolean" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "enabled"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_light_bake_settings",
            "description": "Change light bake settings, or remove the baked lighting from the Scene. resolution is the maximum lightmap size in pixels; texel density is derived from it, so raise it when shadows look blocky and lower it to cut download size. quality trades time for noise (draft to check placement, standard, high before publishing). softness (0 to 1) widens the penumbra of Lights set to baked. removeLightmap:true detaches the lightmap so the Scene renders with realtime lighting only; the Lightmap Asset stays in Assets. To choose whether a Light is baked, use update_component on the Light with bakeMode \"realtime\" or \"baked\": a baked Light is burned into the lightmap with its shadows and stops lighting anything at runtime, so non-target meshes and avatars no longer receive it. Settings changes take effect at the next bake_lighting.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "resolution": { "enum": [256, 512, 1024, 2048, 4096] },
                    "quality": { "enum": ["draft", "standard", "high"] },
                    "softness": { "type": "number", "minimum": 0, "maximum": 1 },
                    "removeLightmap": { "type": "boolean" }
                },
                "required": ["projectId", "sceneId", "expectedRevision"],
                "additionalProperties": false
            }
        },
        {
            "name": "bake_lighting",
            "description": "Bake lighting for the current bake targets into a lightmap, exactly as the Light Bake panel's Bake button does. Studio generates lightmap UVs, path-traces soft shadows, bounced light and ambient occlusion in the Scene View's own scene, saves the result as a Lightmap Asset in the project, and applies it to the Scene. The published world copies those same files, so what the editor shows is what ships. Requires Edit mode, a saved project, at least one target (set_light_bake_targets) and the Scene View in its normal Scene display with models loaded. It can take from seconds to minutes; the call returns when the bake has finished. Returns the Lightmap Asset id, lightmap size, texel density and warnings. Afterward use capture_scene_view to judge the result; re-run after moving targets or changing Lights, because get_light_bake then reports stale.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 }
                },
                "required": ["projectId", "sceneId", "expectedRevision"],
                "additionalProperties": false
            }
        },
        {
            "name": "set_mesh_collision",
            "description": "Set one mesh's collision using the Inspector quick actions. add makes a fixed walkable mesh, remove disables its colliders, exclusive disables ALL Scene colliders including triggers and automatic generation before adding this mesh. Use exclusive only when the user requests scene-wide replacement. Inherited mesh generation is split into explicit meshes; inherited Ball/Cuboid generation is rejected to preserve shape. Inspect the returned sources and capture_scene_view afterward. inspect_colliders reads sources; update_component edits individual physics settings.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "action": { "enum": ["add", "remove", "exclusive"] }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "action"],
                "additionalProperties": false
            }
        },
        {
            "name": "inspect_colliders",
            "description": "Inspect Collider and Rigid Body configuration, including fixable runtime and compile diagnostics. Pass entityIds to limit the read-only inspection.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "entityIds": {
                        "type": "array",
                        "items": { "type": "string", "minLength": 1 },
                        "uniqueItems": true
                    }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "optimize_colliders",
            "description": "Apply the safe Collider diagnostics fixes used by the Scene View: dynamic Trimesh to Convex, duplicate Mesh Collider disable, CCD enable, and surface-value normalization. Pass entityIds to limit the operation.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityIds": {
                        "type": "array",
                        "items": { "type": "string", "minLength": 1 },
                        "uniqueItems": true
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision"],
                "additionalProperties": false
            }
        },
        {
            "name": "get_audio_asset",
            "description": "Read one managed Audio Asset and its project-relative source format, MIME type, and byte length. File bytes, data URLs, and external source paths are never returned.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "audioAssetId": { "type": "string", "minLength": 1 }
                },
                "required": ["audioAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "import_audio_asset",
            "description": "Validate and import one trusted local audio file into managed project storage while Edit is active. MP3, WAV, OGG, FLAC, M4A/AAC and WebM are accepted, covering every container a browser runtime can decode. sourcePath must be an absolute path to a regular non-symlink/non-reparse file no larger than 128 MB. Extension and file signature must agree. The result returns the Audio Asset and project-relative destination, never file bytes, a data URL, or the external source path.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "sourcePath": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 4096
                    },
                    "name": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 100
                    },
                    "folderId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "sourcePath"],
                "additionalProperties": false
            }
        },
        {
            "name": "import_font_asset",
            "description": "Validate and import one trusted local font file into managed project storage while Edit is active. TrueType (.ttf), OpenType (.otf) and WOFF 1.0 (.woff) are accepted; WOFF2 is refused because the text renderer cannot parse it. sourcePath must be an absolute path to a regular non-symlink file no larger than 64 MB. Extension and file signature must agree. The result returns the Font Asset and project-relative destination, never file bytes, a data URL, or the external source path. Reference the imported Asset from a Text component with update_component patch.fontAssetId.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "sourcePath": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 4096
                    },
                    "name": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 100
                    },
                    "folderId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "sourcePath"],
                "additionalProperties": false
            }
        },
        {
            "name": "get_model_asset",
            "description": "Read one Model Asset, its import recipe, stable material slots, source metadata, and derived model metadata without returning file bytes or external paths.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "modelAssetId": { "type": "string", "minLength": 1 }
                },
                "required": ["modelAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "import_model_asset",
            "description": "Validate and import one trusted local single-file GLB, VRM, glTF, OBJ, or Blender .blend model while Edit is active. sourcePath must be an absolute regular non-symlink file; external companion files are not read implicitly. Blender imports require installed Blender, a file no larger than 128 MB with packed textures and localized libraries, and save the editable .blend alongside the display GLB in the project. Use separate .blend files for independently editable parts.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "sourcePath": { "type": "string", "minLength": 1, "maxLength": 4096 },
                    "name": { "type": "string", "minLength": 1, "maxLength": 100 },
                    "folderId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "sourcePath"],
                "additionalProperties": false
            }
        },
        {
            "name": "set_entity_model",
            "description": "Set an existing Entity's Mesh Renderer to a ready Model Asset, or add a Mesh Renderer when it has none. Preserves the Entity ID, name, Transform, other Components and manual children. Supply componentId when there are multiple Mesh Renderers. Uses the Model's default Materials, clears geometry-specific pose overrides, fits automatic Box Colliders to the new Model and keeps manual Box Colliders. Refuses generated model-node targets, a separately baked Mesh Collider, and model replacement that would discard manual child Components or Entities. Does not create a new Entity, import assets, add animation graphs or delete source files. Edit only; use list_assets/get_model_asset first, then inspect the Entity and capture_scene_view.",
            "inputSchema": { "type": "object", "properties": {
                "projectId": { "type": "string", "minLength": 1 },
                "sceneId": { "type": "string", "minLength": 1 },
                "expectedRevision": { "type": "integer", "minimum": 0 },
                "entityId": { "type": "string", "minLength": 1 },
                "modelAssetId": { "type": "string", "minLength": 1 },
                "componentId": { "type": "string", "minLength": 1 }
            }, "required": ["projectId", "sceneId", "expectedRevision", "entityId", "modelAssetId"], "additionalProperties": false }
        },
        {
            "name": "get_texture_asset",
            "description": "Read a persistent Texture Asset, its managed project-relative source metadata, and all normalized color-space, resize, mipmap, sampler, and compression settings. Source file bytes and external paths are never returned.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "textureAssetId": { "type": "string", "minLength": 1 }
                },
                "required": ["textureAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "import_texture_asset",
            "description": "Validate and import one trusted local PNG, JPEG, WebP, AVIF, GIF, BMP, SVG, or KTX2 file into managed project storage while Edit is active. sourcePath must be an absolute path to a regular non-symlink file no larger than 128 MB. The result returns the Texture Asset and project-relative destination, never file bytes or the external source path.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "sourcePath": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 4096
                    },
                    "name": {
                        "type": "string",
                        "minLength": 1,
                        "maxLength": 100
                    },
                    "folderId": { "type": "string", "minLength": 1 },
                    "importSettings": texture_import_settings_schema(false)
                },
                "required": ["projectId", "sceneId", "expectedRevision", "sourcePath"],
                "additionalProperties": false
            }
        },
        {
            "name": "import_skybox_asset",
            "description": "Validate and import a trusted local HDR or EXR equirectangular environment texture, set it as the Scene skybox, and save the operation as one Editor revision.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "sourcePath": { "type": "string", "minLength": 1, "maxLength": 4096 },
                    "name": { "type": "string", "minLength": 1, "maxLength": 100 },
                    "folderId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "sourcePath"],
                "additionalProperties": false
            }
        },
        {
            "name": "import_shader_asset",
            "description": "Validate and import one trusted local UTF-8 GLSL shader file while Edit is active. The source is stored in the project and exposed as a Shader Asset without returning the external path.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "sourcePath": { "type": "string", "minLength": 1, "maxLength": 4096 },
                    "name": { "type": "string", "minLength": 1, "maxLength": 100 },
                    "folderId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "sourcePath"],
                "additionalProperties": false
            }
        },
        {
            "name": "get_shader_asset",
            "description": "Read a managed GLSL Shader Asset source and project-relative metadata. External paths are never returned.",
            "inputSchema": {
                "type": "object",
                "properties": { "shaderAssetId": { "type": "string", "minLength": 1 } },
                "required": ["shaderAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_shader_asset",
            "description": "Replace a managed GLSL Shader Asset source through the same revision, history, and autosave boundary as the Shader Editor.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "shaderAssetId": { "type": "string", "minLength": 1 },
                    "source": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "shaderAssetId", "source"],
                "additionalProperties": false
            }
        },
        {
            "name": "reimport_model_asset",
            "description": "Re-read a project-managed Model Asset source and atomically update its derived metadata while preserving the Model Asset ID and references. Models with blenderSource regenerate their display GLB from the saved project .blend using installed Blender. Save in Blender before reimporting. Edit mode only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "modelAssetId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "modelAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "process_texture_asset",
            "description": "Run a Texture Asset's import settings against its source image, writing the resized or re-encoded result back into the project. update_texture_asset only records maxSize, format and quality; until this runs the original image is what ships. Reports the before and after size, or the reason the settings are already settled. Edit mode only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "textureAssetId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "textureAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "optimize_model_asset",
            "description": "Rewrite a project-managed GLB Model Asset in place with mesh optimization (vertex welding, shared vertex buffers, animation keyframe resampling), optional polygon decimation, and optional Draco compression, keeping Material Slots, node structure and animation clips intact. update_model_asset only records the import recipe; until this runs the original GLB is what ships. Set simplifyRatio to decimate: it is the fraction of polygons to keep, and simplifySourceNodeIndex limits it to one glTF node (the sourceNodeIndex a Model node Entity reports through list_entities). Decimation merges normal and UV seams and is reversible only through revert_asset_optimization. Reports the before and after size, the triangle count when decimating, or that the settings are already settled. Edit mode only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "modelAssetId": { "type": "string", "minLength": 1 },
                    "optimizeMeshes": { "type": "boolean", "default": true },
                    "compressWithDraco": { "type": "boolean", "default": true },
                    "simplifyRatio": { "type": "number", "exclusiveMinimum": 0, "exclusiveMaximum": 1 },
                    "simplifySourceNodeIndex": { "type": "integer", "minimum": 0 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "modelAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "revert_asset_optimization",
            "description": "Point a converted Texture or optimized Model Asset back at the original file it was made from, restoring the import settings used at conversion time. Conversion never rewrites the original, so this always succeeds while the Asset still uses a converted file. Edit mode only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "set_project_thumbnail",
            "description": "Set the saved project thumbnail from an existing browser-decodable Texture or environment Texture Asset without exposing file bytes or external paths.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_model_asset",
            "description": "Persist Model import settings and authoring default Material slot bindings through Editor history and autosave. Set instanceMeshes to batch repeated static opaque meshes in Play and publication without changing source geometry; disable it to restore normal rendering. Animated models, dynamic entities, and scenes with scripts or interaction triggers keep normal rendering. Source-derived geometry changes still require reimport.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "modelAssetId": { "type": "string", "minLength": 1 },
                    "patch": {
                        "type": "object",
                        "properties": {
                            "importSettings": {
                                "type": "object",
                                "properties": {
                                    "scale": { "type": "number", "exclusiveMinimum": 0 },
                                    "generateColliders": { "type": "boolean" },
                                    "optimizeMeshes": { "type": "boolean" },
                                    "importAnimations": { "type": "boolean" },
                                    "instanceMeshes": { "type": "boolean" }
                                },
                                "minProperties": 1,
                                "additionalProperties": false
                            },
                            "materialSlotBindings": {
                                "type": "object",
                                "additionalProperties": { "type": ["string", "null"] }
                            }
                        },
                        "minProperties": 1,
                        "additionalProperties": false
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "modelAssetId", "patch"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_texture_asset",
            "description": "Persist Texture color space, mipmaps, flip Y, resize, wrap, filter, and compression authoring settings in Edit or Play mode. During Play the dependency graph restarts only Entities that consume this Texture directly or through Material and Particle Assets.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "textureAssetId": { "type": "string", "minLength": 1 },
                    "patch": texture_import_settings_schema(true)
                },
                "required": ["projectId", "sceneId", "expectedRevision", "textureAssetId", "patch"],
                "additionalProperties": false
            }
        },
        {
            "name": "create_document_asset",
            "description": "Create a persistent authored Material or Particle Asset, optionally inside an Asset folder, through the same revision and history boundary as the Editor.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "kind": { "type": "string", "enum": ["material", "particle"] },
                    "name": { "type": "string", "minLength": 1, "maxLength": 100 },
                    "folderId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "kind"],
                "additionalProperties": false
            }
        },
        {
            "name": "get_particle_asset",
            "description": "Read a persistent Particle Asset and all normalized authoring properties.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "particleAssetId": { "type": "string", "minLength": 1 }
                },
                "required": ["particleAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_particle_asset",
            "description": "Persist Particle Asset simulation, emission, shape, lifetime, velocity, color, size, and renderer settings. Runtime ctx.particles overrides remain Play-only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "particleAssetId": { "type": "string", "minLength": 1 },
                    "patch": { "type": "object", "minProperties": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "particleAssetId", "patch"],
                "additionalProperties": false
            }
        },
        {
            "name": "list_script_templates",
            "description": "List the built-in, offline Script templates available to create_script_asset and apply_script_template, including their category and required Asset, Component, and Entity bindings.",
            "inputSchema": {
                "type": "object",
                "properties": {},
                "additionalProperties": false
            }
        },
        {
            "name": "get_script_asset",
            "description": "Read the TypeScript source and project-relative path of a Script Asset.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "scriptAssetId": { "type": "string" }
                },
                "required": ["scriptAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "create_script_asset",
            "description": "Create a TypeScript or TSX Script Asset in the open visual project and select it in Assets. Set templateId to an ID from list_script_templates, or set source for custom code; do not send both. Built-in templates choose their declared language automatically. For custom JSX source set language to tsx. Omitting both keeps the runnable default template. The currently open Script Editor buffer is preserved. Play does not typecheck Scripts; get_publish_readiness with verifyBuild: true runs the strict check publishing uses.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "name": { "type": "string", "minLength": 1 },
                    "folderId": { "type": "string" },
                    "templateId": { "type": "string", "minLength": 1 },
                    "language": { "type": "string", "enum": ["ts", "tsx"] },
                    "source": { "type": "string" }
                },
                "required": ["projectId", "sceneId", "expectedRevision"],
                "additionalProperties": false
            }
        },
        {
            "name": "apply_script_template",
            "description": "Create a built-in Script template and attach a Script Component referencing it to one existing Entity. The Asset and Component are committed as one editor revision and one Undo history entry. Configure any required Asset or Entity properties afterward with update_script_component.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "templateId": { "type": "string", "minLength": 1 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "name": { "type": "string", "minLength": 1 },
                    "folderId": { "type": "string" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "templateId", "entityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_script_asset",
            "description": "Replace a Script Asset's TypeScript source. This remains available during Play, awaits recompilation, and returns sourceSaved, runtimeUpdated, and compileErrors. compileErrors come from Play's transpile and never include TypeScript type errors; publishing typechecks Scripts strictly, so check with get_publish_readiness verifyBuild: true. A failed live compile keeps the previous running module. Declare every Asset or Entity used by the source through update_script_component.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "scriptAssetId": { "type": "string" },
                    "source": { "type": "string" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "scriptAssetId", "source"],
                "additionalProperties": false
            }
        },
        {
            "name": "capture_scene_debug",
            "description": "Read live Scene View renderer metrics or start/stop a bounded, MCP-owned WebM capture. This does not change SceneDocument, AssetManifest, selection, or Undo history. metrics returns FPS, frame time, draw calls, triangles, visible mesh count, geometry/texture memory counts, and camera Far. start accepts durationMs from 1000 to 15000; stop saves the recording to the app debug-captures directory and returns its path. The clip records the Scene View as shown, editing helpers included; for a take without them use set_recording_viewport with showEditorHelpers:false and start_recording, and for one still frame use capture_scene_view with showEditorHelpers:false.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "action": { "type": "string", "enum": ["metrics", "start", "stop"] },
                    "durationMs": { "type": "integer", "minimum": 1000, "maximum": 15000 }
                },
                "required": ["projectId", "sceneId", "action"],
                "additionalProperties": false
            }
        },
        {
            "name": "capture_scene_view",
            "description": "Return the rendered Scene View as an MCP image, with a saved PNG path for reference. No external file access is needed. Point the camera with set_scene_view_camera first. By default the picture is the Scene View as the author sees it, editing helpers included: the grid, the transform gizmo, selection and Collider outlines, and light, audio and spawn markers. Pass showEditorHelpers:false to compare the world itself with a reference: that one frame is drawn without those helpers and in the Scene display mode, the way thumbnails and the recording view draw it, and the Scene View then returns to what it showed. The selection and saved settings such as editor.gizmo.gridVisible stay as they are, so never change them to clean a capture. A showEditorHelpers that is not a boolean is rejected with INVALID_ARGUMENT. For world authoring, set authoringView to spawn (camera at spawn eye height) or iso (isometric camera); this records a capture ID for review_world_authoring. Changes no scene content.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "authoringView": { "type": "string", "enum": ["spawn", "iso"] },
                    "showEditorHelpers": { "type": "boolean", "description": "Default true. false leaves the grid, gizmo, selection outline and helper markers out of this frame only." }
                },
                "required": ["projectId", "sceneId"],
                "additionalProperties": false
            }
        },
        {
            "name": "set_scene_view_camera",
            "description": "Move the Scene View camera. Give a named view (top and bottom look straight down and up, front/back/left/right look along an axis, iso is the default three-quarter view), or focusEntityId to frame one Entity's real rendered bounds the way the editor's focus shortcut does, or an explicit position and target. distance overrides how far back the camera sits. A named view with no Entity keeps the current look-at point, so switching to top answers what the current subject looks like from above. Returns the resulting position and target; changes nothing in the project.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "preset": {
                        "type": "string",
                        "enum": ["top", "bottom", "front", "back", "left", "right", "iso"]
                    },
                    "focusEntityId": { "type": "string", "minLength": 1 },
                    "position": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 3,
                        "maxItems": 3
                    },
                    "target": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 3,
                        "maxItems": 3
                    },
                    "distance": { "type": "number", "minimum": 0.1, "maximum": 5000 }
                },
                "required": ["projectId", "sceneId"],
                "additionalProperties": false
            }
        },
        {
            "name": "start_recording",
            "description": "Start recording the Scene View into a video file at the stored recording profile (aspect ratio, size, frame rate), or return the take that is already running. Idempotent: calling it twice never opens a second file; the result says whether a new take started (started: true) or an existing one continues. The recording view is shown and the saved recording camera is applied unless showViewport is false. Frames are streamed to disk, so a take may run for hours; a take stops by itself after 6 hours. On a WebView without MediaRecorder (WebKitGTK on Linux) the frames are handed to an FFmpeg found on PATH instead; without one the result is status failed with a message. For a saved world, the file and metadata land in Recording inside the open world project, excluded from Git; the caller cannot choose a path outside that project. Does not change the project.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "label": { "type": "string", "maxLength": 80, "description": "Short name kept in the file name and sidecar, e.g. the session or the client run." },
                    "profile": {
                        "type": "object",
                        "description": "Overrides the stored profile for this take only.",
                        "properties": {
                            "aspectRatio": { "type": "string", "enum": ["16:9", "9:16", "1:1", "4:5"] },
                            "shortEdge": { "type": "integer", "enum": [720, 1080, 1440] },
                            "frameRate": { "type": "integer", "enum": [30, 60] }
                        },
                        "additionalProperties": false
                    },
                    "showViewport": { "type": "boolean", "description": "Show the recording view while recording. Default true." }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "stop_recording",
            "description": "Stop the running take, wait for the file to be flushed and closed, and return its path, duration and size. Idempotent: when nothing is recording it returns the current state (stopped: false) without error, and while a stop is already in progress it waits for that same completion. A sidecar JSON with the project, scene, client, profile and camera is written next to the video.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "get_recording_status",
            "description": "Read the recording state machine: status (idle, recording, stopping, completed, failed), session id, elapsed time, bytes written, frame count, file path, the stored profile, viewport settings and camera. Read-only; call it before start_recording when the previous run may have left a take running.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "set_recording_profile",
            "description": "Set the frame the next take records: aspectRatio 16:9, 9:16, 1:1 or 4:5; shortEdge 720, 1080 or 1440 pixels (the long edge follows the ratio, e.g. 9:16 at 1080 is 1080x1920); frameRate 30 or 60. Never fails while recording: the result's effectiveFrom says whether the running take keeps its own profile (next-recording) or the change applies now. Returns the resolved width and height.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "aspectRatio": { "type": "string", "enum": ["16:9", "9:16", "1:1", "4:5"] },
                    "shortEdge": { "type": "integer", "enum": [720, 1080, 1440] },
                    "frameRate": { "type": "integer", "enum": [30, 60] }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "set_recording_viewport",
            "description": "Show or hide the recording view and choose what it draws. visible swaps the editor into the recording layout: the Scene View becomes a letterboxed frame of the profile's aspect ratio. cameraSource 'recording' shows the saved recording camera (moved with set_recording_camera); 'editor' records whatever the Scene View camera does. showEditorUi keeps Hierarchy, Inspector and Assets around the frame. showEditorHelpers draws the grid, gizmo, selection and helper icons into the frame (off for a clean take). showRecordingIndicator shows the small REC badge, which is never part of the recorded pixels. Only the fields given change.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "visible": { "type": "boolean" },
                    "cameraSource": { "type": "string", "enum": ["recording", "editor"] },
                    "showEditorUi": { "type": "boolean" },
                    "showEditorHelpers": { "type": "boolean" },
                    "showRecordingIndicator": { "type": "boolean" }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "get_recording_viewport",
            "description": "Read the recording view settings, the profile with its resolved width and height, the recording camera pose and whether a Scene View is currently feeding frames. Read-only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "set_recording_camera",
            "description": "Move the recording camera. fitScene frames everything drawn in the Scene, leaving out sky-sized meshes over 100 m (a skybox sphere, a horizon plane) and reporting how many it skipped as skippedLargeMeshCount (call it again after the world grows); focusEntityId frames one Entity's real rendered bounds; preset picks a direction (top, front, back, left, right, iso) and keeps the current look-at unless something is being framed; position and target place it literally; distance overrides how far back it sits; fov sets the vertical field of view in degrees. The pose is saved per project and applied to the Scene View only while the recording view is shown with cameraSource 'recording', so calling this never disturbs the author's editing camera. Returns the resulting pose; changes nothing in the project.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 },
                    "fitScene": { "type": "boolean" },
                    "focusEntityId": { "type": "string", "minLength": 1 },
                    "preset": { "type": "string", "enum": ["top", "front", "back", "left", "right", "iso"] },
                    "position": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 3,
                        "maxItems": 3
                    },
                    "target": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 3,
                        "maxItems": 3
                    },
                    "distance": { "type": "number", "minimum": 0.1, "maximum": 5000 },
                    "fov": { "type": "number", "minimum": 10, "maximum": 150 }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "get_recording_camera",
            "description": "Read the saved recording camera pose (position, target, fov) and whether it is currently driving the Scene View. Read-only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string", "minLength": 1 },
                    "sceneId": { "type": "string", "minLength": 1 }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "set_play_mode",
            "description": "Start or stop the visual editor Play session. Starting Play compiles saved Scripts and executes them without a separate approval dialog, matching the Studio Play button. Compilation failure leaves the editor in Edit mode. Read get_editor_context.scriptRuntime afterward to check runtime failures. Script execution is not sandboxed.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "mode": { "type": "string", "enum": ["play", "edit"] },
                    "unapprovedPolicy": {
                        "type": "string",
                        "enum": ["skip"],
                        "description": "Legacy compatibility field. Script approval has been removed; this value no longer changes execution."
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "mode"],
                "additionalProperties": false
            }
        },
        {
            "name": "search_external_assets",
            "description": "Use xrift-transparent-textures for 30 bundled transparent PNG illustrations (rabbit, animals, flowers, leaves, clouds, effects and decorations), licensed MIT. Search Poly Haven / ambientCG for CC0 assets, or shared-material-library for GLB models and PNG textures/masks with per-asset licenses (unspecified does not grant permission). Search CC0 models (furniture, seating, props, plants, shrubs, flowers, rocks, lighting fixtures, modular building parts, industrial equipment), PBR textures/materials, and HDRIs. Matches the query against name, description, category and tags. Model results carry polycount and dimensionsMm (width, depth, height in millimetres): compare polycount with the budget set for the world and dimensionsMm with the space the model goes into. Poly Haven trees are photogrammetry in the millions of triangles; make trees in Blender or from lighter parts instead. Returns external IDs for get_external_asset_options and install_external_asset.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "providerId": { "type": "string", "enum": ["poly-haven", "ambient-cg", "shared-material-library", "xrift-transparent-textures"] },
                    "query": { "type": "string" },
                    "kind": { "type": "string", "enum": ["hdri", "texture", "model"] },
                    "limit": { "type": "integer", "minimum": 1, "maximum": 120 }
                },
                "additionalProperties": false
            }
        },
        {
            "name": "get_external_asset_options",
            "description": "For xrift-transparent-textures, use resolution original and omit format. List installable resolutions and formats for Poly Haven / ambientCG, or file variants for shared-material-library. For shared-material-library pass the returned resolution id (filename) to install_external_asset; animated GLBs are separate variants.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "providerId": { "type": "string", "enum": ["poly-haven", "ambient-cg", "shared-material-library", "xrift-transparent-textures"] },
                    "externalId": { "type": "string" }
                },
                "required": ["externalId"],
                "additionalProperties": false
            }
        },
        {
            "name": "install_external_asset",
            "description": "For xrift-transparent-textures, use resolution original and omit format: saves the exact bundled PNG plus an alpha-blended, double-sided Material. For shared-material-library, use the filename resolution from get_external_asset_options and omit format: GLB becomes a Model, PNG/mask becomes a Texture. Preserve and check its license; unspecified does not grant permission. Download a Poly Haven or ambientCG asset into the open project and create XRift Studio assets: an HDRI becomes an environment Texture (applySkybox makes it the sky at once), a texture bundle becomes a PBR Material ready for set_material, and a Poly Haven Model is validated and saved as a self-contained glTF Model Asset to place with place_asset. Choose resolution from the download budget set for the world; larger textures multiply its size. Read polycount from search_external_assets before installing a model. ambientCG Models remain catalog-only until a compatible glTF download is available.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "providerId": { "type": "string", "enum": ["poly-haven", "ambient-cg", "shared-material-library", "xrift-transparent-textures"] },
                    "externalId": { "type": "string" },
                    "resolution": { "type": "string", "minLength": 1 },
                    "format": { "type": "string", "enum": ["hdr", "exr", "gltf", "glb"] },
                    "applySkybox": { "type": "boolean" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "externalId", "resolution"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_scene_settings",
            "description": "Update persisted Skybox, Sky Shader, Fog, ambient light, camera, post effects, and editor viewport settings through XRift Studio history and autosave. postprocessing.order sets which post effect layer is applied first, which changes the look of the same settings; postprocessing.ao/bloom/grading each switch one layer on or off. skybox.materialAssetId assigns a Custom Shader Material as the procedural sky; it draws the background instead of the image and the gradient. This is supported during Edit and Play; Play reflects the shared Scene settings immediately. Whether post effects belong is the blueprint's call: a request for a high-end look may want bloom or grading, a light world may not. They change every viewer's frame on WebGL and cost frame time on weak devices, so judge them by a capture_scene_view comparison rather than by habit.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "skybox": {
                        "type": "object",
                        "properties": {
                            "enabled": { "type": "boolean" },
                            "iblEnabled": { "type": "boolean" },
                            "projection": { "type": "string", "enum": ["infinite", "box", "dome"] },
                            "imageAssetId": { "type": ["string", "null"], "minLength": 1 },
                            "materialAssetId": { "type": ["string", "null"], "minLength": 1 },
                            "topColor": { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" },
                            "bottomColor": { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" },
                            "offset": { "type": "number" },
                            "exponent": { "type": "number", "minimum": 0.01 },
                            "rotationDegrees": { "type": "number" },
                            "flipY": { "type": "boolean" },
                            "exposure": { "type": "number", "minimum": 0 },
                            "meshPosition": {
                                "type": "array",
                                "items": { "type": "number" },
                                "minItems": 3,
                                "maxItems": 3
                            },
                            "meshRotationDegrees": {
                                "type": "array",
                                "items": { "type": "number" },
                                "minItems": 3,
                                "maxItems": 3
                            },
                            "meshScale": {
                                "type": "array",
                                "items": { "type": "number", "minimum": 0.001 },
                                "minItems": 3,
                                "maxItems": 3
                            },
                            "center": {
                                "type": "array",
                                "items": { "type": "number" },
                                "minItems": 3,
                                "maxItems": 3
                            }
                        },
                        "minProperties": 1,
                        "additionalProperties": false
                    },
                    "fog": {
                        "type": "object",
                        "properties": {
                            "enabled": { "type": "boolean" },
                            "color": { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" },
                            "near": { "type": "number", "minimum": 0 },
                            "far": { "type": "number", "minimum": 0.001 }
                        },
                        "minProperties": 1,
                        "additionalProperties": false
                    },
                    "ambient": {
                        "type": "object",
                        "properties": {
                            "enabled": { "type": "boolean" },
                            "color": { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" },
                            "intensity": { "type": "number", "minimum": 0 }
                        },
                        "minProperties": 1,
                        "additionalProperties": false
                    },
                    "camera": {
                        "type": "object",
                        "properties": {
                            "near": { "type": "number", "minimum": 0.01 },
                            "far": { "type": "number", "minimum": 1 },
                            "fov": { "type": "number", "minimum": 1, "maximum": 179 }
                        },
                        "minProperties": 1,
                        "additionalProperties": false
                    },
                    "postprocessing": {
                        "type": "object",
                        "properties": {
                            "enabled": { "type": "boolean" },
                            "order": {
                                "description": "Application order of the reorderable layers, first applied first. Every id has to appear exactly once. AO is not orderable: it re-renders the scene, so it always runs first.",
                                "type": "array",
                                "items": { "type": "string", "enum": ["bloom", "grading"] },
                                "minItems": 2,
                                "maxItems": 2,
                                "uniqueItems": true
                            },
                            "exposure": { "type": "number", "minimum": 0 },
                            "hdr": {
                                "type": "object",
                                "properties": {
                                    "enabled": { "type": "boolean" },
                                    "toneMapping": { "type": "string", "enum": ["aces", "none"] }
                                },
                                "minProperties": 1,
                                "additionalProperties": false
                            },
                            "bloom": {
                                "type": "object",
                                "properties": {
                                    "enabled": { "type": "boolean" },
                                    "threshold": { "type": "number", "minimum": 0 },
                                    "strength": { "type": "number", "minimum": 0 },
                                    "radius": { "type": "number", "minimum": 0 }
                                },
                                "minProperties": 1,
                                "additionalProperties": false
                            },
                            "ao": {
                                "type": "object",
                                "properties": {
                                    "enabled": { "type": "boolean" },
                                    "radius": { "type": "number", "minimum": 0.1 },
                                    "minDistance": { "type": "number", "minimum": 0 },
                                    "maxDistance": { "type": "number", "minimum": 0.001 }
                                },
                                "minProperties": 1,
                                "additionalProperties": false
                            },
                            "grading": {
                                "type": "object",
                                "properties": {
                                    "enabled": { "type": "boolean" },
                                    "contrast": { "type": "number", "minimum": 0 },
                                    "saturation": { "type": "number", "minimum": 0 },
                                    "temperature": { "type": "number", "minimum": -1, "maximum": 1 },
                                    "tint": { "type": "number", "minimum": -1, "maximum": 1 }
                                },
                                "minProperties": 1,
                                "additionalProperties": false
                            }
                        },
                        "minProperties": 1,
                        "additionalProperties": false
                    },
                    "vegetation": {
                        "type": "object",
                        "properties": {
                            "enabled": { "type": "boolean" },
                            "windStrength": { "type": "number", "minimum": 0 },
                            "windSpeed": { "type": "number", "minimum": 0 },
                            "gustStrength": { "type": "number", "minimum": 0 },
                            "windDirectionDegrees": { "type": "number" }
                        },
                        "minProperties": 1,
                        "additionalProperties": false
                    },
                    "editor": {
                        "type": "object",
                        "properties": {
                            "backgroundColor": { "type": "string", "pattern": "^#[0-9a-fA-F]{6}$" },
                            "gizmo": {
                                "type": "object",
                                "properties": {
                                    "size": { "type": "number", "minimum": 0.1 },
                                    "gridVisible": { "type": "boolean" },
                                    "gridSize": { "type": "number", "minimum": 1 },
                                    "gridDivisions": { "type": "integer", "minimum": 1 },
                                    "snapEnabled": { "type": "boolean" },
                                    "translateSnap": { "type": "number", "minimum": 0.001 },
                                    "rotateSnapDegrees": { "type": "number", "minimum": 0.1 },
                                    "scaleSnap": { "type": "number", "minimum": 0.001 }
                                },
                                "minProperties": 1,
                                "additionalProperties": false
                            }
                        },
                        "minProperties": 1,
                        "additionalProperties": false
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision"],
                "anyOf": [
                    { "required": ["skybox"] },
                    { "required": ["fog"] },
                    { "required": ["ambient"] },
                    { "required": ["camera"] },
                    { "required": ["postprocessing"] },
                    { "required": ["vegetation"] },
                    { "required": ["editor"] }
                ],
                "additionalProperties": false
            }
        },
        {
            "name": "place_asset",
            "description": "Place a project asset (Model, Prefab, Audio, a picture Texture, or an installed external Model) into the current XRift Studio scene and select the created entity. A Texture lands as an Image Entity: a one metre wide quad showing the picture at its own aspect ratio, centred on position — the way to hang photos in a gallery or put a poster on a wall; resize it with update_component (width, height) and rotate it to face the room with update_transform. Environment Textures (HDRI) are not placeable; they go to the skybox. The origin of a Model lands at position, so read get_entity_bounds or sample_terrain_point to put its base on the floor, and vary yaw and scale between copies of the same asset instead of repeating an identical instance; rotation (radians) and scale set them in this same write. A Prefab lands as one Entity that draws the whole Prefab with its origin at position; get_entity_bounds measures what it draws. Change every copy through the Prefab's source Entity and update_prefab_from_source, not through a copy.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "position": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 3,
                        "maxItems": 3
                    },
                    "rotation": { "type": "array", "items": { "type": "number" }, "minItems": 3, "maxItems": 3 },
                    "scale": { "type": "array", "items": { "type": "number" }, "minItems": 3, "maxItems": 3 },
                    "parentEntityId": { "type": ["string", "null"] }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "list_entities",
            "description": "List every entity in the current scene with its hierarchy (parentId/children) and components.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "list_component_definitions",
            "description": "List the central Editor Component registry with stable definition IDs, categories, project-kind availability, multiplicity, and required Asset kinds. World projects also return worldComponents: experience selection, official field definitions, builtin recipe IDs, editable prefab fields, placement/verification guidance and current component instances. Consider ScreenShareDisplay first for sharing work or presentations; Mirror for avatar viewing; TagBoard for event tag selection. Call this instead of guessing add_component definitionId values. Use place_builtin_prefab for a ready official component, or create_empty_entity/add_component/update_component for custom dimensions and properties; verify from actual usage viewpoints.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "get_entity_components",
            "description": "Read one Entity's enabled state and complete serialized Component list, including the stable definitionId for each registered Component. An authored R3F root also returns r3fAuthoring with version, revision and complete retained source; read this exact root before revising it with apply_r3f_scene. Generated children are not independent source roots. The original of a Prefab returns prefabSources, and a placed copy returns prefabInstances with the sourceEntityId to edit before update_prefab_from_source; the sourceEntityId inside a prefab-instance Component names an Entity of the Prefab document, not of the Scene.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "entityId": { "type": "string", "minLength": 1 }
                },
                "required": ["entityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "get_entity_bounds",
            "description": "Measure how big an Entity actually is: the axis-aligned world box (min, max, center, size) for the Entity and, by default, its whole subtree, plus its own untransformed local box. get_entity_components returns a Transform and no extent, so this is what answers whether two things overlap, how high to place something, or how far apart to space a row. unmeasuredEntityIds names Entities whose Mesh extent could not be resolved rather than leaving them out of the box. A placed Prefab is measured from the content it draws, reported under its own Entity ID.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "entityId": { "type": "string", "minLength": 1 },
                    "includeDescendants": { "type": "boolean" }
                },
                "required": ["entityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "create_primitive",
            "description": "Create a builtin primitive shape (box, sphere, cylinder, cone, or plane) as a new scene entity. This is the blockout tool: floors, walls, platforms, steps, counters, pillars and abstract structures start as primitives with a real Material (materialAssetId here, or set_material afterwards) and are sized through update_transform. A box floor carrying a real Material (a PBR bundle from install_external_asset, a catalog preset, or one authored here) is one good ground for rooms, streets, stages, plazas and floating worlds; a Terrain is only for landscapes. Do not leave the default grey Material on a primitive that ships.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "shape": { "type": "string", "enum": ["box", "sphere", "cylinder", "cone", "plane"] },
                    "materialAssetId": { "type": "string" },
                    "position": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 3,
                        "maxItems": 3
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "shape"],
                "additionalProperties": false
            }
        },
        {
            "name": "get_terrain",
            "description": "Read one Terrain's size, resolution, height range, sample count, and assigned Material without returning the complete height array.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 }
                },
                "required": ["entityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "sample_terrain_point",
            "description": "Read the ground at one Terrain-local X/Z: the interpolated height, the same point in world space, the slope in degrees, whether the cell is a hole, and each grass layer's coverage there. Call this before placing anything on a sculpted Terrain — the document stores heights as a flat array, so y=0 is only correct on ground nobody has raised.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "point": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 2,
                        "maxItems": 2
                    }
                },
                "required": ["entityId", "point"],
                "additionalProperties": false
            }
        },
        {
            "name": "list_terrain_presets",
            "description": "List the shaped Terrain presets the Create menu offers (meadow, rolling hills, valley, plateau, island, ridge, basin, dunes) with their footprint and default grass set, and the ground surface catalog with each surface's tunable uniforms, ranges and defaults. create_terrain only makes a flat plate; these are what a shaped, planted, textured Terrain starts from. A Terrain fits whenever the blueprint wants relief in the ground; indoor, urban, stage and abstract worlds usually build their floor from primitives, recipes or models instead, and the blueprint decides which. Every preset arrives with a default grass set, so pass grassPresetId null to create_terrain_from_preset when the ground should read as sand, stone, snow, moss or bare earth.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "create_terrain_from_preset",
            "description": "Place a shaped Terrain from a preset, already sculpted and planted, instead of sculpting a flat plate stamp by stamp. Omit grassPresetId to keep the preset's own grass, or pass null to place it bare. Omit position and it lands clear of the Terrains already in the scene, because two Terrains over the same ground tear into moire bands; overlappingTerrainCount reports any overlap rather than blocking it. Whether the ground is a landscape is the blueprint's call, and a blueprint that wants relief should use this freely; the trap is reaching for it as the default floor because the tool list is heavy with Terrain. Place the signature element, lighting and materials before returning to Terrain or grass parameters; a capture_scene_view frame, not a hunch, decides whether the ground needs another pass.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "presetId": { "type": "string", "minLength": 1 },
                    "grassPresetId": { "type": ["string", "null"] },
                    "materialAssetId": { "type": "string", "minLength": 1 },
                    "position": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 3,
                        "maxItems": 3
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "presetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "apply_terrain_surface",
            "description": "Paint a Terrain's ground with a surface preset from the catalog, blending materials by height and slope. The preset's height bands are absolute metres, so they are fitted to this Terrain's own elevation range unless parameters are given — applied unchanged on a Terrain of a different scale the ground comes out one flat colour, which reads as a broken shader. The surface lands as an ordinary Material, so it can be retuned afterwards with the Material tools.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "surfaceId": { "type": "string", "minLength": 1 },
                    "parameters": {
                        "type": "object",
                        "description": "Uniform values from list_terrain_presets; numbers are clamped to the listed range and colours are #rrggbb.",
                        "additionalProperties": { "type": ["number", "string"] }
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "surfaceId"],
                "additionalProperties": false
            }
        },
        {
            "name": "create_terrain",
            "description": "Create a static height-sampled Terrain with a fixed Trimesh Collider. It starts flat; use sculpt_terrain for deterministic Raise, Lower, Set Height, Smooth, Stamp, and Paint Holes operations. For a flat floor use create_primitive instead: a Terrain costs a height field and a Trimesh Collider and only pays off when the ground has relief.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "name": { "type": "string", "minLength": 1, "maxLength": 100 },
                    "width": { "type": "number", "minimum": 0.5, "maximum": 512 },
                    "depth": { "type": "number", "minimum": 0.5, "maximum": 512 },
                    "resolution": { "type": "integer", "minimum": 9, "maximum": 257 },
                    "materialAssetId": { "type": "string", "minLength": 1 },
                    "position": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 3,
                        "maxItems": 3
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision"],
                "additionalProperties": false
            }
        },
        {
            "name": "sculpt_terrain",
            "description": "Apply one deterministic Terrain brush stamp in local X/Z coordinates. Raise and Lower use height strength; Flatten and Stamp require targetHeight; Smooth uses strength as a 0..1 blend; hole-add and hole-remove change the actual runtime mesh. Fetch the latest editor context after the write.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "kind": { "type": "string", "enum": ["raise", "lower", "flatten", "smooth", "stamp", "hole-add", "hole-remove"] },
                    "center": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 2,
                        "maxItems": 2
                    },
                    "radius": { "type": "number", "exclusiveMinimum": 0 },
                    "strength": { "type": "number", "exclusiveMinimum": 0 },
                    "targetHeight": { "type": "number", "minimum": -256, "maximum": 256 },
                    "falloff": { "type": "number", "minimum": 0, "maximum": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "kind", "center", "radius", "strength"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_terrain",
            "description": "Resize or resample a Terrain while preserving its sculpted heights and hole mask. Omitted values keep their current setting.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "width": { "type": "number", "minimum": 0.5, "maximum": 512 },
                    "depth": { "type": "number", "minimum": 0.5, "maximum": 512 },
                    "resolution": { "type": "integer", "minimum": 9, "maximum": 257 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "list_terrain_grass_types",
            "description": "List the Terrain grass catalog: every grass type with its default blade size and colours, every one-step preset with the layers it expands into, and the density, slope, height-band and per-layer instance limits the grass tools enforce. Call this before adding or tuning a grass layer instead of guessing typeId or presetId values. Read this to pick a preset; a tuning pass starts from a capture_scene_view frame that shows a defect, not from this list.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "apply_terrain_grass_preset",
            "description": "Replace a Terrain's grass layers with one preset's stack, matching the Inspector's one-step vegetation button. This discards existing layers, including any painted coverage; use add_terrain_grass_layer to add to a stack instead. How much grass matters is the blueprint's call. The trap is retuning it blind: change a layer after a capture_scene_view frame shows a concrete defect (colour that fights the sky, blades floating over a path, bald patches), not as a substitute for adding a landmark, props or lighting.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "presetId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "presetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "add_terrain_grass_layer",
            "description": "Add one grass layer to a Terrain. Blades are placed by rule rather than stored, so a layer is a density, a world-height band, a slope limit and a seed; appearance overrides the type's colours and blade size for this layer only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "typeId": { "type": "string", "minLength": 1 },
                    "density": { "type": "number", "minimum": 0, "maximum": 40 },
                    "heightRange": {
                        "type": "array",
                        "items": { "type": "number", "minimum": -1000, "maximum": 1000 },
                        "minItems": 2,
                        "maxItems": 2
                    },
                    "slopeLimitDegrees": { "type": "number", "minimum": 0, "maximum": 90 },
                    "seed": { "type": "integer", "minimum": 0, "maximum": 2147483647 },
                    "appearance": terrain_grass_appearance_schema()
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "typeId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_terrain_grass_layer",
            "description": "Change one grass layer's type, density, height band, slope limit, seed or appearance, and optionally move it in the draw order with index. Send patch.appearance as null to drop every override back to the type, an appearance field as null to clear just that one, and patch.mask as null to discard painted coverage. Call it for one defect a capture_scene_view frame shows, change the one field that causes it, and capture again; a chain of blind grass edits does not raise the quality of a world.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "layerId": { "type": "string", "minLength": 1 },
                    "index": { "type": "integer", "minimum": 0 },
                    "patch": {
                        "type": "object",
                        "properties": {
                            "typeId": { "type": "string", "minLength": 1 },
                            "density": { "type": "number", "minimum": 0, "maximum": 40 },
                            "heightRange": {
                                "type": "array",
                                "items": { "type": "number", "minimum": -1000, "maximum": 1000 },
                                "minItems": 2,
                                "maxItems": 2
                            },
                            "slopeLimitDegrees": { "type": "number", "minimum": 0, "maximum": 90 },
                            "seed": { "type": "integer", "minimum": 0, "maximum": 2147483647 },
                            "appearance": {
                                "anyOf": [
                                    terrain_grass_appearance_schema(),
                                    { "type": "null" }
                                ]
                            },
                            "mask": { "type": "null" }
                        },
                        "minProperties": 1,
                        "additionalProperties": false
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "layerId", "patch"],
                "additionalProperties": false
            }
        },
        {
            "name": "delete_terrain_grass_layer",
            "description": "Remove one grass layer from a Terrain, along with any coverage painted on it.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "layerId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "layerId"],
                "additionalProperties": false
            }
        },
        {
            "name": "paint_terrain_grass",
            "description": "Paint or erase one grass layer's coverage with a soft-edged brush in Terrain-local X/Z. A layer's rules cannot express \"not here\", so this is how grass is kept off a path or a clearing; erasing everywhere a layer covers drops the mask again.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "layerId": { "type": "string", "minLength": 1 },
                    "mode": { "type": "string", "enum": ["paint", "erase"] },
                    "center": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 2,
                        "maxItems": 2
                    },
                    "radius": { "type": "number", "exclusiveMinimum": 0 },
                    "strength": { "type": "number", "exclusiveMinimum": 0, "maximum": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "layerId", "mode", "center", "radius"],
                "additionalProperties": false
            }
        },
        {
            "name": "list_scene_recipes",
            "description": "List assembled 3D sets, glTF material examples and gimmicks for the current project kind. Returns shelf, category, part count, part kinds, operating notes, Graph behaviours and, where present, Script behaviours. For a ready-to-drive car, select scene-recipe.custom-vehicle on the gimmicks shelf and use apply_scene_recipe; it contains editable GLB body, two seats, four wheels and exhaust, with behavior Scripts. It is world-only and needs a fixed ground Collider. Use the returned notes to plan placement and verify in Play; listing or placement is not multiplayer verification.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "apply_scene_recipe",
            "description": "Place a set from list_scene_recipes as an editable Entity subtree, importing its normal Models and creating the required Particle, Script or Graph Assets. scene-recipe.custom-vehicle adds the configured car hierarchy, with ground following enabled (45-degree slope limit); it does not implement wall collision, suspension or falling physics. Wheels and exhaust use received Vehicle movement on each viewer, not an interact Graph or per-particle network messages. Inspect the returned children with get_entity_components and adjust update_transform; confirm driving in Play and shared behavior in XRift separately. Omit position to use the catalog placement grid. Requires a saved project in Edit mode.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "recipeId": { "type": "string", "minLength": 1 },
                    "position": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 3,
                        "maxItems": 3
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "recipeId"],
                "additionalProperties": false
            }
        },
        {
            "name": "place_builtin_prefab",
            "description": "Place a builtin official XRift component into the scene. Read list_component_definitions worldComponents for purpose and placement guidance: ScreenShareDisplay for live screen sharing (not VideoScreen), Mirror for avatar viewing, TagBoard for event tag selection. Reserve audience, operator and circulation areas before placement. The response includes componentId and placementGuidance. After placement, inspect get_entity_components, orient and size with update_transform, and capture_scene_view from audience/operator positions. Prefab properties are protected except listed editable fields; for custom component dimensions use create_empty_entity/add_component/update_component instead. Test sharing/tag selection in a supported runtime; a placed placeholder is not functional verification.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "recipeId": {
                        "type": "string",
                        "enum": [
                            "xrift-prefab.spawn-point",
                            "xrift-prefab.mirror",
                            "xrift-prefab.portal",
                            "xrift-prefab.tag-board",
                            "xrift-prefab.entry-log-board",
                            "xrift-prefab.video-screen",
                            "xrift-prefab.video-player",
                            "xrift-prefab.live-video-player",
                            "xrift-prefab.screen-share-display"
                        ]
                    },
                    "position": {
                        "type": "array",
                        "items": { "type": "number" },
                        "minItems": 3,
                        "maxItems": 3
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "recipeId"],
                "additionalProperties": false
            }
        },
        {
            "name": "create_prefab",
            "description": "Create a reusable project Prefab Asset from an Entity and its child hierarchy. Use it when the same object repeats across the place (trees, benches, lamps, stalls): finish one copy, create the Prefab from the Entity that owns it, then place_asset the returned prefabAssetId for each further copy and vary each copy with update_transform. Separately built copies each need every later fix applied again. The source Entity stays in the Scene as the editable original and one of the copies. The Prefab's origin is the source Entity's own origin: its position only places that copy, while its rotation, scale, children and Components form the Prefab. An offset carried by a child moves every copy, so author the object around the source origin (base at y=0); an apply_r3f_scene root needs its top-level group at the origin, then update_transform the root. The result returns contentBounds around the origin and originWarning when the content sits beside it. To change every copy, edit the original and call update_prefab_from_source. get_editor_context.prefabs lists existing Prefabs; reuse one before building the object again. A copy cannot change the Prefab's content, so vary copies by Transform, give a recurring different shape or colour its own Prefab, and unpack_prefab_instance one copy that must differ alone. Duplicating the original with duplicate_entity makes unlinked Entities. Official XRift components use place_builtin_prefab instead.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "name": { "type": "string", "minLength": 1, "maxLength": 100 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_prefab_from_source",
            "description": "Apply the current hierarchy and Components of a project Prefab's source Entity to the Prefab so every placed copy follows, the same as the Inspector's 「プレハブに反映」. Call it after editing the original: apply_r3f_scene on its root, update_component, set_material, add_component or update_transform on its children. The source Entity's own position is that copy's placement and is not applied; its rotation, scale, children and Components are. Find the original in get_editor_context.prefabs or get_entity_components.prefabInstances. The content inside a placed copy cannot be edited per copy; its own Transform, enabled state and added Components stay with that copy. Rejected when the source Entity was deleted (unpack_prefab_instance with makeSource true restores an original from a copy) or is in another Scene, or when the source contains a copy of the same Prefab. An unchanged source returns changed false without a new revision. Writes that change an original return prefabsPendingUpdate until this is called, and get_editor_context.prefabs shows sourceChanged. Capture the copies with capture_scene_view afterwards.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "prefabAssetId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "prefabAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "unpack_prefab_instance",
            "description": "Turn one placed Prefab copy into ordinary editable Entities under the same Entity, drawn exactly as before (Unpack). Use it when one copy must differ from the others: unpack it, then edit its Entities; the Prefab and the other copies stay unchanged. With makeSource true the unpacked Entities become the Prefab's new editable original instead, so a Prefab whose original was deleted (update_prefab_from_source returns PREFAB_SOURCE_MISSING) can be changed again: edit the returned rootEntityId, then update_prefab_from_source. The previous original, if any, stays as unlinked Entities. A copy made from an apply_r3f_scene root returns r3fRootEntityId, which apply_r3f_scene can revise after get_entity_components. Rejected for an Entity without exactly one Prefab copy, and makeSource for a Prefab with several top-level Entities.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "makeSource": { "type": "boolean" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "add_component",
            "description": "Add a Component from the central Editor registry to an existing Entity. Call list_component_definitions for valid definitionId values. For scripting.script, also pass the Script Asset ID returned by list_assets. For interaction.trigger, pass the Interactivity Asset ID as interactivityAssetId. For core.image (a picture on a flat quad: gallery walls, posters, a clock face with a Text child below it), pass the picture's Texture Asset ID as textureAssetId; omit it to add an empty quad and set patch.textureAssetId later with update_component. To create a new Entity with the picture in one call, place_asset with the Texture instead.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string" },
                    "scriptAssetId": { "type": "string" },
                    "interactivityAssetId": { "type": "string" },
                    "textureAssetId": { "type": "string" },
                    "definitionId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "definitionId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_component",
            "description": "Persist supported Component fields and enabled state through Editor history. Built-in Mesh Renderer, Rigid Body, Collider, Light, Text, Image, Audio Source, Animation, and Particle Emitter patches use the same validators as Inspector, and each type accepts exactly the keys its Inspector edits; an unknown key for that type is rejected. Mesh Renderer patches can update enabled, complete materialBindings, Cast/Receive Shadow, static Model pose, and optional maxDistance (null clears the Mesh Far Clip and restores Scene Camera Far). Image patches take textureAssetId (a picture Texture; empty string clears it), width, height (a number, or null to follow the picture's own aspect ratio), anchorX, anchorY, color, opacity, alphaMode (cutout or blend), doubleSided and lit. Text patches take the Text Inspector fields including background. Use update_transform for Transform values and update_script_component for Script properties/references.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 },
                    "patch": {
                        "type": "object",
                        "minProperties": 1,
                        "description": "Fields of the target Component type. Mesh Renderer keys are listed below; other types accept their Inspector fields (Image: textureAssetId, width, height, anchorX, anchorY, color, opacity, alphaMode, doubleSided, lit).",
                        "properties": {
                            "enabled": { "type": "boolean" },
                            "textureAssetId": { "type": "string" },
                            "width": { "type": "number", "exclusiveMinimum": 0 },
                            "height": { "type": ["number", "null"], "exclusiveMinimum": 0 },
                            "anchorX": { "type": "string", "enum": ["left", "center", "right"] },
                            "anchorY": { "type": "string", "enum": ["top", "middle", "bottom"] },
                            "color": { "type": "string" },
                            "opacity": { "type": "number", "minimum": 0, "maximum": 1 },
                            "alphaMode": { "type": "string", "enum": ["cutout", "blend"] },
                            "doubleSided": { "type": "boolean" },
                            "lit": { "type": "boolean" },
                            "materialBindings": {
                                "type": "array",
                                "items": {
                                    "type": "object",
                                    "properties": {
                                        "slot": { "type": "string", "minLength": 1 },
                                        "materialAssetId": { "type": "string", "minLength": 1 },
                                        "sourceNodeIndex": { "type": "integer", "minimum": 0 }
                                    },
                                    "required": ["slot", "materialAssetId"],
                                    "additionalProperties": false
                                }
                            },
                            "castShadow": { "type": "boolean" },
                            "receiveShadow": { "type": "boolean" },
                            "maxDistance": { "type": ["number", "null"], "minimum": 0.1, "maximum": 1000000 },
                            "modelPose": {
                                "type": ["object", "null"],
                                "properties": {
                                    "bones": { "type": "object" },
                                    "morphTargets": { "type": "object" },
                                    "nodes": { "type": "object" }
                                },
                                "additionalProperties": false
                            }
                        },
                        "additionalProperties": true
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "componentId", "patch"],
                "additionalProperties": false
            }
        },
        {
            "name": "remove_component",
            "description": "Remove a Component from an Entity through Editor history. Transform is required and cannot be removed; protected built-in XRift Components preserve their authoring lock.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "componentId": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "componentId"],
                "additionalProperties": false
            }
        },
        {
            "name": "set_entity_enabled",
            "description": "Persist an Entity's enabled state. For a shared-source Model node (entity with modelNode) this also toggles the node's visibility inside the Model's rendered geometry. During Play the authoring and running scenes synchronize immediately.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string", "minLength": 1 },
                    "enabled": { "type": "boolean" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "enabled"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_script_component",
            "description": "Update Script Component values, reference allowlists, or runIn. play-and-edit previews Render in Edit without start/update; Play runs the normal lifecycle. During Play, property-only changes reach the same instance on the next frame; reference changes restart only the affected Entity.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string" },
                    "componentId": { "type": "string" },
                    "properties": { "type": "object" },
                    "runIn": { "type": "string", "enum": ["play", "play-and-edit"], "description": "Use play-and-edit for visible Render previews while editing. Script modules are evaluated; start and update run only in Play." },
                    "assetReferences": {
                        "type": "array",
                        "items": { "type": "string", "minLength": 1 },
                        "uniqueItems": true,
                        "description": "Complete allowlist of project Asset IDs reachable through ctx.assets. Send [] to clear it."
                    },
                    "entityReferences": {
                        "type": "array",
                        "items": { "type": "string", "minLength": 1 },
                        "uniqueItems": true,
                        "description": "Complete allowlist of Entity IDs reachable through ctx.find. Send [] to clear it."
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "componentId"],
                "anyOf": [
                    { "required": ["properties"] },
                    { "required": ["assetReferences"] },
                    { "required": ["entityReferences"] }
                ],
                "additionalProperties": false
            }
        },
        {
            "name": "update_transform",
            "description": "Update position, rotation, and/or scale on an existing entity's Transform component.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string" },
                    "position": { "type": "array", "items": { "type": "number" }, "minItems": 3, "maxItems": 3 },
                    "rotation": { "type": "array", "items": { "type": "number" }, "minItems": 3, "maxItems": 3 },
                    "scale": { "type": "array", "items": { "type": "number" }, "minItems": 3, "maxItems": 3 },
                    "componentId": { "type": "string" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "set_material",
            "description": "Persist a Material Asset assignment to a mesh slot on an existing entity in Edit or Play mode. During Play only the affected Entity restarts. For temporary Play-only changes, use Script ctx.materials.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string" },
                    "materialAssetId": { "type": "string" },
                    "slot": { "type": "string" },
                    "meshComponentId": { "type": "string" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "materialAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "get_material_asset",
            "description": "Read a persistent Material Asset with canonical glTF material properties and KHR_texture_transform values. For temporary Play-only changes on one Entity, author a Script with ctx.materials instead.",
            "inputSchema": {
                "type": "object",
                "properties": { "materialAssetId": { "type": "string" } },
                "required": ["materialAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_material_asset",
            "description": "Persist one Material Asset in Edit or Play: core glTF factors and textures, alpha, rendering, UV transforms, KHR extensions, MToon shading and outlines. Choose patch.shadingModel standard, mtoon-0.x or mtoon-1.0 to change the type while retaining colors, textures and each UV; Standard preserves MToon-only settings for switching back. MToon 0.x is the legacy shading compatibility mode; its persisted extension still uses specVersion 1.0. patch.extensions.VRMC_materials_mtoon updates individual toon/outline parameters, or null removes the active extension. Use pbrMetallicRoughness.baseColorFactor [r,g,b,a] for lit color and outlineColorFactor/outlineWidthFactor for the outline. Texture aliases baseColor, metallicRoughness, normal, occlusion and emissive remain supported. Custom shaders do not support shadingModel; use get_custom_shader/update_custom_shader for their uniforms. For multiple Materials or component-only RGB/UV changes use the Edit-only update_material_assets tool. Read back with get_material_asset and inspect an assigned mesh. During Play only consuming Entities restart.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "materialAssetId": { "type": "string" },
                    "patch": material_patch_schema()
                },
                "required": ["projectId", "sceneId", "expectedRevision", "materialAssetId", "patch"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_material_assets",
            "description": "Edit-only bulk Material authoring in one revision, Undo step and autosave. First read list_assets/get_material_asset and get_editor_context. assetIds may include other Assets or Custom Shader Materials: they remain unchanged and skippedAssets gives the reason; an unknown ID rejects the entire call. Supply exactly one of patch or fieldUpdates. patch uses the same parameters as update_material_asset and merges against each Material's own data. When shading types differ, send only patch.shadingModel (standard, mtoon-0.x, mtoon-1.0) first, preserving each color, texture, UV and saved toon settings, then fetch context again. Settings edits require one common builtin shading type. fieldUpdates addresses canonical property dot paths without a properties prefix: e.g. extensions.VRMC_materials_mtoon.outlineWidthFactor, extensions.VRMC_materials_mtoon.shadeColorFactor.0, or pbrMetallicRoughness.baseColorTexture.transform.offset.0. Vector component changes retain other components; textureAssetId changes retain each UV. UV or scale changes skip Materials without that texture binding. KHR extension enabled Boolean paths toggle their dependencies as in the Inspector. shader and metadata paths are excluded. All field updates form one atomic edit. updatedMaterialAssetIds reports actual changes; equal values create no revision. Read every changed Material back and capture_scene_view to inspect assigned meshes. Use update_material_asset for a single Material during Play.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetIds": { "type": "array", "items": { "type": "string", "minLength": 1 }, "minItems": 1, "maxItems": 200, "uniqueItems": true },
                    "patch": material_patch_schema(),
                    "fieldUpdates": {
                        "type": "array", "minItems": 1, "maxItems": 128,
                        "items": {
                            "type": "object",
                            "properties": {
                                "path": { "type": "string", "minLength": 1, "description": "Supported canonical Material property path, including .0/.1/.2/.3 vector components and texture UV components. Paths must be unique in one call." },
                                "value": { "type": ["number", "string", "boolean", "array", "object", "null"], "description": "Value for this property; its type and range are validated against the shared Material fields." }
                            },
                            "required": ["path", "value"], "additionalProperties": false
                        }
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetIds"],
                "oneOf": [
                    { "required": ["patch"], "not": { "required": ["fieldUpdates"] } },
                    { "required": ["fieldUpdates"], "not": { "required": ["patch"] } }
                ],
                "additionalProperties": false
            }
        },
        {
            "name": "list_material_presets",
            "description": "List the Material catalogs an author picks from: sky shaders by category, water surfaces, glow tints for emissive fixtures, and one Material per glTF material extension (clearcoat, anisotropy, transmission, volume, dispersion, iridescence, sheen, specular, emissive strength, IOR, unlit) with the same Material minus the extension beside it, each with its named parameters, ranges and defaults. create_custom_shader takes arbitrary GLSL, which is the wrong tool for \"make this look like a sky\" — writing one from scratch invents numbers this catalog already has. Terrain ground surfaces are in list_terrain_presets instead, because they are chosen together with a Terrain shape.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "create_material_from_preset",
            "description": "Create one Material from a catalog preset: a sky or water shader Material with optional parameter overrides, a glow tint, or a glTF material extension Material (kind gltf) such as clearcoat car paint, brushed-metal anisotropy, transmissive glass, iridescence or dispersion. Returns the Material Asset id and the next step, because none is finished on its own — a sky Material becomes the sky only once update_scene_settings points the skybox at it, and water and gltf are Materials assigned to a mesh with set_material. A gltf preset needs something behind or beside it to read: use apply_scene_recipe with the matching 見本 set when the point is to see what the extension does, and this tool when the point is to use the surface. Re-creating an already installed preset reports alreadyInstalled rather than duplicating it.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "kind": { "type": "string", "enum": ["sky", "water", "glow", "gltf"] },
                    "presetId": { "type": "string", "minLength": 1 },
                    "parameters": {
                        "type": "object",
                        "description": "Uniform values from list_material_presets; numbers are clamped to the listed range and colours are #rrggbb. Not accepted for glow or gltf, which are finished Materials.",
                        "additionalProperties": { "type": ["number", "string"] }
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "kind", "presetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "create_custom_shader",
            "description": "Create a reusable Material with an authored GLSL Custom Shader (kind classic-r3f), or attach a starter/provided Custom Shader to an existing Material. Choose it for a surface an ordinary Material cannot express, such as a ShaderMaterial taken from a code-built React Three Fiber world; for a sky or water look use list_material_presets instead. shader.uniforms maps each GLSL uniform name to { kind, ... }: number, color (#rrggbb), vector (2 to 4 numbers), matrix (9 numbers for mat3 or 16 for mat4, column-major), array (1 to 4096 flat numbers for float[], vecN[] or matN[]; a mat2 is an array of 4; standalone headsets guarantee only 224 vec4 rows per fragment program), texture (sampler2D from a Texture Asset: an image, a KTX2, or an EXR, which is read as float data in the precision its file stores), texture-3d (sampler3D cut from a strip image whose slices sit side by side, such as a 32-cubed colour table drawn as 1024 x 32; slices defaults to width / height and each side may be 256 texels at most) and texture-cube (samplerCube from faces, six { textureAssetId } in +X, -X, +Y, -Y, +Z, -Z order, all one square size). A texture kind takes colorSpace, filter, wrapS and wrapT (texture-3d also wrapR) and keeps the three.js loader orientation, where the top row of the picture is v = 1; in a texture-3d the top row of each slice is v = 0 and the leftmost slice is w = 0. A texture or texture-cube is sampled at full size only unless generateMipmaps is true: send it for a picture that is tiled or seen from far away, or it shimmers, and add anisotropy (2 to 16, with filter linear) for a surface seen at a slant. A uniform named uWindDirection (vector of 2), uWindSpeed or uWindTurbulence (number) receives the Scene's wind in place of its saved value, and uSunDirection, uSunColor or uAmbientColor (vector of 3), uSunIntensity or uAmbientIntensity (number) the Scene's strongest Directional Light and its Ambient Light: on a primitive, a Terrain or a Model, in Edit, Play and the published world. texture-3d and texture-cube need an image that is not KTX2, EXR or HDR. shader.variants needs at least one entry and holds defines, side, transparent and depthWrite, and may add blending (normal, additive, multiply or subtractive) and frustumCulled. Blending does not move a variant into the transparent pass on its own: for a glow send transparent true, depthWrite false and blending additive. Send frustumCulled false only for the variant whose vertex shader moves its meshes away from their own bounds, because those meshes are then drawn even when off screen. The shader is saved inside the Material and is immediately available to set_material, Scene View, Play, and compile. Fails with CUSTOM_SHADER_INVALID, with the reason for each uniform or variant in details.diagnostics, and with CUSTOM_SHADER_TEXTURE_INVALID when a texture uniform names a Texture Asset that is missing or that its kind cannot read; nothing is saved in either case. That validation checks the shape only, not whether the GLSL compiles. The result's compile field reports whether the Scene View could compile and link it: status ok, or error with compile.issues, one per failed program, holding the GLSL compiler's own programLog, vertexLog and fragmentLog plus lines[] whose line is the line in your own source (reportedLine is the number in the raw log, which also counts the code three.js puts in front). The shader is saved even when it does not compile, and its Material then draws nothing, so fix the reported lines with update_custom_shader. status pending (the driver was still compiling after 5 seconds) or unknown (no Scene View was showing) means there is no outcome yet: call get_custom_shader for it. Next, assign it with set_material and check the result with capture_scene_view.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "materialAssetId": { "type": "string", "minLength": 1 },
                    "name": { "type": "string", "minLength": 1, "maxLength": 100 },
                    "folderId": { "type": "string", "minLength": 1 },
                    "shader": custom_shader_schema("Optional complete or partial classic-r3f shader. Omitted fields use the starter shader.", 0)
                },
                "required": ["projectId", "sceneId", "expectedRevision"],
                "additionalProperties": false
            }
        },
        {
            "name": "get_custom_shader",
            "description": "Read the authored GLSL, uniforms, variants, and animated time uniform stored in a Material, and compile it in the Scene View to report compile. The shader comes in the shape create_custom_shader accepts: every uniform kind (number, color, vector, matrix, array, texture, texture-3d, texture-cube) and every variant field (defines, side, transparent, depthWrite, blending, frustumCulled). A variant without blending is drawn normal and one without frustumCulled is culled. Call it before update_custom_shader, because that tool replaces uniforms or variants whole. Choose it to learn why a Material draws nothing, to read in full a failure listed in get_editor_context.customShaderErrors, or after a write answered pending or unknown. compile.status is ok, error, pending or unknown. On error each of compile.issues carries programLog, vertexLog, fragmentLog and lines[] (line is your own source line, reportedLine the line in the raw log); origin check is the Material compiled on a plain mesh for this call, origin scene is the program a mesh in the Scene is drawn with, which an instanced or skinned mesh can fail on its own. Compiling changes nothing in the project, and the call never waits for a Material nothing draws. Returns CUSTOM_SHADER_NOT_FOUND when the Material is still PBR or an OpenBrush preset.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "materialAssetId": { "type": "string", "minLength": 1 }
                },
                "required": ["materialAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_custom_shader",
            "description": "Validate and persist a partial GLSL Custom Shader update inside one Material. Each key of patch replaces that field whole: to change one uniform, or one variant's blending or frustumCulled, read get_custom_shader, edit the entry and send the complete uniforms or variants back. The uniform kinds, the sampler options of a texture uniform (filter, generateMipmaps, anisotropy, wrap), the variant fields and their limits are the ones create_custom_shader describes. Updates use the same project, scene, revision, history, autosave, Play dependency, and Scene View path as Material editing. Invalid data is rejected with CUSTOM_SHADER_INVALID and details.diagnostics naming the uniform or variant, and a texture uniform whose Texture Asset is missing or unreadable for its kind with CUSTOM_SHADER_TEXTURE_INVALID; neither changes the document. That validation only checks the shape (void main() in both stages, uniforms, variants): GLSL that passes it is saved even when it does not compile, and the Material then draws nothing. Read compile in the result, which has the same shape as in get_custom_shader: on status error correct the lines named in compile.issues[].lines[].line and send the patch again. Check the change with capture_scene_view on a mesh that wears the Material.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "materialAssetId": { "type": "string", "minLength": 1 },
                    "patch": custom_shader_schema("The shader fields to replace. At least one.", 1)
                },
                "required": ["projectId", "sceneId", "expectedRevision", "materialAssetId", "patch"],
                "additionalProperties": false
            }
        },
        {
            "name": "set_material_texture_transform",
            "description": "Persist glTF KHR_texture_transform tiling (scale), offset, rotation, and TEXCOORD set for a Material texture slot in Edit or Play mode. During Play only consuming Entities restart. The slot must already contain a Texture Asset. Script-loaded Texture transforms remain runtime-only.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "materialAssetId": { "type": "string" },
                    "slot": { "type": "string", "enum": ["baseColor", "metallicRoughness", "normal", "occlusion", "emissive"] },
                    "offset": { "type": "array", "items": { "type": "number" }, "minItems": 2, "maxItems": 2 },
                    "scale": { "type": "array", "items": { "type": "number" }, "minItems": 2, "maxItems": 2 },
                    "rotationDegrees": { "type": "number" },
                    "texCoord": { "type": "integer", "minimum": 0 },
                    "reset": { "type": "boolean" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "materialAssetId", "slot"],
                "additionalProperties": false
            }
        },
        {
            "name": "rename_entity",
            "description": "Rename an existing entity.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string" },
                    "name": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "name"],
                "additionalProperties": false
            }
        },
        {
            "name": "duplicate_entity",
            "description": "Duplicate an entity and its child hierarchy, optionally reparenting or repositioning the copy. A duplicate of a Prefab's original is unlinked and never follows later Prefab updates (the result says so); place_asset the Prefab for a copy that does. Duplicating a placed Prefab copy keeps it linked.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string" },
                    "parentEntityId": { "type": ["string", "null"] },
                    "position": { "type": "array", "items": { "type": "number" }, "minItems": 3, "maxItems": 3 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "reparent_entity",
            "description": "Move an entity hierarchy under another entity or Scene Root. During Play, the authoring and running scenes are synchronized immediately.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string" },
                    "parentEntityId": { "type": ["string", "null"] },
                    "siblingIndex": { "type": "integer", "minimum": 0 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId", "parentEntityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "delete_entity",
            "description": "Delete an entity and its child hierarchy from the scene. A shared-source Model node (entity with modelNode) is part of its Model and cannot be deleted: it is hidden instead and the result says so; re-show it with set_entity_enabled. Deleting a Prefab's original leaves its placed copies drawn but unchangeable; the result returns orphanedPrefabs, and unpack_prefab_instance with makeSource true restores an original from a copy.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "entityId"],
                "additionalProperties": false
            }
        },
        {
            "name": "create_empty_entity",
            "description": "Create an empty transform-only entity, useful as a group or container.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "name": { "type": "string" },
                    "parentEntityId": { "type": ["string", "null"] }
                },
                "required": ["projectId", "sceneId", "expectedRevision"],
                "additionalProperties": false
            }
        },
        {
            "name": "list_interactivity_operations",
            "description": "List KHR_interactivity operation templates and their flow/value sockets supported by XRift Studio. Unknown extension operations can still be preserved generically.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "list_interactivity_recipes",
            "description": "List the ready-made Interactivity Graph recipes the editor offers. Only recipes Play and the published world actually run are listed; each says whether its graph reacts to being pressed (usesInteract) or to the Entity being held, released or used (usesGrab).",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        },
        {
            "name": "apply_interactivity_recipe",
            "description": "Create an Interactivity Graph Asset from a recipe and, when entityId is given, attach it through an Interaction Trigger and add the official Component the recipe needs: Interactable if it reacts to being pressed, Grabbable if it reacts to being held and nothing at or above the Entity is grabbable yet. A held object cannot be pressed, so use a grab recipe for an item. One editor revision. Use list_interactivity_recipes for the ids.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "recipeId": { "type": "string" },
                    "entityId": { "type": "string" },
                    "name": { "type": "string" },
                    "folderId": { "type": ["string", "null"] },
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "number" }
                },
                "required": ["recipeId"],
                "additionalProperties": false
            }
        },
        {
            "name": "get_interactivity_asset",
            "description": "Read a reusable Interactivity Asset as canonical KHR_interactivity JSON, including validation diagnostics.",
            "inputSchema": {
                "type": "object",
                "properties": { "assetId": { "type": "string" } },
                "required": ["assetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "create_interactivity_asset",
            "description": "Create a reusable KHR_interactivity Asset. `start` (the default) gives one event/onStart entry point to build from; `empty` gives a graph with no nodes.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "name": { "type": "string", "minLength": 1 },
                    "folderId": { "type": ["string", "null"] },
                    "template": { "type": "string", "enum": ["start", "empty"] }
                },
                "required": ["projectId", "sceneId", "expectedRevision"],
                "additionalProperties": false
            }
        },
        {
            "name": "create_model_animation_graph",
            "description": "Create a KHR_interactivity Asset that plays every animation clip of a Model Asset at once, looping, on event/onStart. The Asset is created only; attach it to an Entity with add_component (interaction.trigger) to make it run.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "modelAssetId": { "type": "string" },
                    "name": { "type": "string", "minLength": 1 },
                    "folderId": { "type": ["string", "null"] }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "modelAssetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "add_interactivity_node",
            "description": "Add any KHR_interactivity operation node to a graph. Known operations receive XRift socket templates; unknown operations remain canonical generic nodes, with an optional defining extension name.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "op": { "type": "string", "minLength": 1 },
                    "extension": { "type": "string", "minLength": 1 },
                    "position": { "type": "array", "items": { "type": "number" }, "minItems": 2, "maxItems": 2 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "op"],
                "additionalProperties": false
            }
        },
        {
            "name": "connect_interactivity_nodes",
            "description": "Connect two KHR_interactivity nodes through a named flow or value socket. Invalid references are rejected atomically. A flow cycle is a loop and is allowed; a value cycle cannot be evaluated and is rejected.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "kind": { "type": "string", "enum": ["flow", "value"] },
                    "sourceNode": { "type": "integer", "minimum": 0 },
                    "sourceSocket": { "type": "string", "minLength": 1 },
                    "targetNode": { "type": "integer", "minimum": 0 },
                    "targetSocket": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "kind", "sourceNode", "sourceSocket", "targetNode", "targetSocket"],
                "additionalProperties": false
            }
        },
        {
            "name": "set_interactivity_value",
            "description": "Set a canonical inline value on a KHR_interactivity node input socket using a glTF type signature such as bool, int, float, float2, float3, float4, or ref. The signature is how a fixed value gets its shape: a socket wired to nothing sends this literal, and the same socket sends a number or a vector depending on it. A socket whose type the operation fixes, such as a delay in seconds or a loop count, only accepts that signature.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "nodeIndex": { "type": "integer", "minimum": 0 },
                    "socket": { "type": "string", "minLength": 1 },
                    "signature": { "type": "string", "minLength": 1 },
                    "value": { "type": "array", "minItems": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "nodeIndex", "socket", "signature", "value"],
                "additionalProperties": false
            }
        },
        {
            "name": "set_interactivity_configuration",
            "description": "Set a canonical operation configuration array, such as a pointer, event, variable, or type reference, on a KHR_interactivity node.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "nodeIndex": { "type": "integer", "minimum": 0 },
                    "key": { "type": "string", "minLength": 1 },
                    "value": { "type": "array", "minItems": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "nodeIndex", "key", "value"],
                "additionalProperties": false
            }
        },
        {
            "name": "configure_interactivity_material_pointer",
            "description": "Configure a pointer/get, pointer/set, or pointer/interpolate node to target a supported glTF Material property, including KHR_texture_transform tiling properties.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "nodeIndex": { "type": "integer", "minimum": 0 },
                    "materialAssetId": { "type": "string" },
                    "presetId": {
                        "type": "string",
                        "enum": [
                            "base-color", "metallic", "roughness", "emissive",
                            "normal-scale", "occlusion-strength", "double-sided",
                            "base-color-tiling", "base-color-offset", "base-color-rotation",
                            "metallic-roughness-tiling", "normal-tiling", "occlusion-tiling",
                            "emissive-tiling"
                        ]
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "nodeIndex", "materialAssetId", "presetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "disconnect_interactivity_socket",
            "description": "Remove a named flow output or value input connection from a KHR_interactivity node.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "kind": { "type": "string", "enum": ["flow", "value"] },
                    "nodeIndex": { "type": "integer", "minimum": 0 },
                    "socket": { "type": "string", "minLength": 1 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "kind", "nodeIndex", "socket"],
                "additionalProperties": false
            }
        },
        {
            "name": "delete_interactivity_node",
            "description": "Delete a KHR_interactivity node and atomically reindex or remove every flow/value reference to it.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "nodeIndex": { "type": "integer", "minimum": 0 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "nodeIndex"],
                "additionalProperties": false
            }
        },
        {
            "name": "validate_interactivity_asset",
            "description": "Validate node declarations, references, inline types, graph indexes, and value cycles for a reusable KHR_interactivity Asset without changing the project. Also reports which nodes the Play runtime will not execute.",
            "inputSchema": {
                "type": "object",
                "properties": { "assetId": { "type": "string" } },
                "required": ["assetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_interactivity_asset",
            "description": "Replace the whole KHR_interactivity extension of an Asset with canonical JSON. Writes a graph in one call instead of node by node; refused unless the JSON parses as a valid extension.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "extension": { "type": "object" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "extension"],
                "additionalProperties": false
            }
        },
        {
            "name": "simulate_interactivity_asset",
            "description": "Run a graph without a renderer and report what happens and when: animation starts and stops, property writes with the seconds they are spread over, events, logs, the first time each node runs, and which nodes are never reached. This is the Editor timeline as data and the way to debug delays, loops and dead branches. Changes nothing.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "entry": { "type": "string", "enum": ["start", "interact", "grab", "release", "use-start", "use-end"] },
                    "horizonSeconds": { "type": "number", "exclusiveMinimum": 0, "maximum": 600 },
                    "stepSeconds": { "type": "number", "exclusiveMinimum": 0, "maximum": 1 }
                },
                "required": ["assetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "add_interactivity_graph",
            "description": "Add a behavior graph to an Interactivity Asset, or copy an existing one with duplicateFromGraphIndex. An Asset holds up to 64 graphs, and every graph of an Asset runs.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "name": { "type": "string", "minLength": 1 },
                    "duplicateFromGraphIndex": { "type": "integer", "minimum": 0 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "update_interactivity_graph",
            "description": "Rename a behavior graph, or make it the Asset's default graph with isDefault. The default is the graph used when a Model embeds the extension or an export runs a single graph.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "name": { "type": "string", "minLength": 1 },
                    "isDefault": { "type": "boolean" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "graphIndex"],
                "additionalProperties": false
            }
        },
        {
            "name": "delete_interactivity_graph",
            "description": "Delete one behavior graph from an Interactivity Asset, keeping the default-graph index pointing where it did. The last remaining graph cannot be deleted.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "graphIndex"],
                "additionalProperties": false
            }
        },
        {
            "name": "move_interactivity_node",
            "description": "Move a node's card on the graph canvas. Set avoidOverlap to push it clear of the cards already there instead of landing on top of one.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "nodeIndex": { "type": "integer", "minimum": 0 },
                    "position": { "type": "array", "items": { "type": "number" }, "minItems": 2, "maxItems": 2 },
                    "avoidOverlap": { "type": "boolean" }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "nodeIndex", "position"],
                "additionalProperties": false
            }
        },
        {
            "name": "duplicate_interactivity_node",
            "description": "Copy a node with its inline values and configuration, placed clear of the original. Connections are not copied. Pass targetGraphIndex to paste it into another graph of the same Asset, where its operation and value types are resolved again.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "targetGraphIndex": { "type": "integer", "minimum": 0 },
                    "nodeIndex": { "type": "integer", "minimum": 0 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "nodeIndex"],
                "additionalProperties": false
            }
        },
        {
            "name": "layout_interactivity_graph",
            "description": "Lay every card of one graph out left to right in flow order, the same arrangement the Editor's align button produces. Use it after building a graph so an author opens a readable canvas.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId"],
                "additionalProperties": false
            }
        },
        {
            "name": "configure_interactivity_trigger_action",
            "description": "Point an xrift/setProperty or xrift/toggleProperty node at an Entity, Component and property from list_interaction_trigger_targets, and set its value, the seconds the change takes, and the easing curve. The value is written with the type the property needs, and an unknown Entity, Component or property is refused rather than saved as a graph that does nothing. Omit the target fields to adjust only the value, duration or easing of the action already configured. Several rows of one Entity can share a componentId: every Component row of the graph's own Entity (__xrift_self__) has an empty one. The property then picks the row, and targetKind, as list_interaction_trigger_targets reports it, picks it outright; a property name only Components share, such as color on __xrift_self__, is refused without targetKind. A property whose kind is \"asset\" takes valueAssetId instead of value, and one whose kind is \"string\" takes text: neither is a number the value socket can hold, so both are stored beside the target. Passing an empty valueAssetId puts the Scene's own Asset back.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "projectId": { "type": "string" },
                    "sceneId": { "type": "string" },
                    "expectedRevision": { "type": "integer", "minimum": 0 },
                    "assetId": { "type": "string" },
                    "graphIndex": { "type": "integer", "minimum": 0 },
                    "nodeIndex": { "type": "integer", "minimum": 0 },
                    "entityId": { "type": "string" },
                    "componentId": { "type": "string" },
                    "targetKind": { "type": "string", "minLength": 1 },
                    "property": { "type": "string", "minLength": 1 },
                    "value": {},
                    "valueAssetId": { "type": "string" },
                    "text": { "type": "string" },
                    "durationSeconds": { "type": "number", "minimum": 0 },
                    "easing": {
                        "type": "string",
                        "enum": [
                            "linear", "ease-in", "ease-out", "ease-in-out",
                            "ease-in-strong", "ease-out-strong", "ease-out-back"
                        ]
                    }
                },
                "required": ["projectId", "sceneId", "expectedRevision", "assetId", "nodeIndex"],
                "additionalProperties": false
            }
        },
        {
            "name": "list_interaction_trigger_targets",
            "description": "List every Entity and Component an Interaction Trigger action can write to, with the exact property names, value kinds, ranges and enum options each one accepts. Call this before wiring xrift/interaction action nodes: a property name that is not on this list validates as a graph and then does nothing at runtime.",
            "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
        }
    ])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    #[test]
    fn world_creation_policy_replaces_scaffolding_without_discarding_authored_work() {
        let instructions = mcp_authoring_instructions();
        for expected in ["ワールド全体", "初期形状を残すためだけに不要な要素を足さない", "Never infer disposable content by a name or ID alone",
            "starterEntityIds", "依頼範囲外の制作物や作者の手動編集は壊さず残す", "最初の保存時点", "完成条件を満たしたら終了し", "existing run budget unchanged"] {
            assert!(instructions.contains(expected), "missing creation policy: {expected}");
        }
        assert!(instructions.contains("target=current selects the project to work in"));
        assert!(instructions.contains("床や小物1点だけではワールド完成とは言えない"));
        assert!(instructions.contains("get_world_authoring_guide(topic:r3f)"));
        assert!(!instructions.contains("UTF-8で48,000バイト"), "route details load only when selected");
        let characters = instructions.chars().count();
        assert!(characters < 6500, "MCP core must stay bounded: {characters} characters");
        eprintln!("MCP instructions: {characters} characters, {} UTF-8 bytes", instructions.len());
    }

    #[test]
    fn publish_readiness_can_build_like_publishing_without_uploading() {
        let tools = tool_definitions();
        let find = |name: &str| tools.as_array().unwrap().iter().find(|tool| tool["name"] == name).unwrap();
        let readiness = find("get_publish_readiness");
        assert_eq!(readiness["inputSchema"]["properties"]["verifyBuild"]["type"], "boolean");
        assert_eq!(readiness["inputSchema"]["required"], json!(["projectId", "sceneId"]));
        let description = readiness["description"].as_str().unwrap();
        for expected in ["verifyBuild", "scriptTypeErrors", "never uploads", "Play only transpiles Scripts"] {
            assert!(description.contains(expected), "get_publish_readiness must explain {expected}");
        }
        // The Script tools are where an AI client learns Play's compileErrors
        // are not the publish check; without the pointer it reports a world
        // ready that the publish build then rejects.
        for name in ["create_script_asset", "update_script_asset"] {
            assert!(find(name)["description"].as_str().unwrap().contains("verifyBuild"), "{name} must point at verifyBuild");
        }
        assert!(mcp_authoring_instructions().contains("verifyBuild:true"));
    }

    #[test]
    fn source_authoring_tools_expose_complete_source_revision_and_progressive_guides() {
        let tools = tool_definitions();
        let find = |name: &str| tools.as_array().unwrap().iter().find(|tool| tool["name"] == name).unwrap();
        let guide = find("get_world_authoring_guide");
        assert_eq!(guide["inputSchema"]["properties"]["topic"]["enum"], json!(["overview", "r3f", "assets", "blender", "spatial-ui", "environment", "model-quality", "refinement"]));
        assert!(guide["inputSchema"]["properties"].get("projectId").is_none());
        assert_eq!(find("update_scene_settings")["inputSchema"]["properties"]["ambient"]["properties"]["enabled"]["type"], "boolean");
        let apply = find("apply_r3f_scene");
        assert_eq!(apply["inputSchema"]["required"], json!(["projectId", "sceneId", "expectedRevision", "name", "source"]));
        assert_eq!(apply["inputSchema"]["properties"]["entityId"]["type"], json!(["string", "null"]));
        assert_eq!(apply["inputSchema"]["properties"]["source"]["maxLength"], 48000);
        assert!(apply["description"].as_str().unwrap().contains("latest complete r3fAuthoring.source"));
    }

    #[test]
    fn repeated_objects_are_led_to_one_prefab_that_every_copy_follows() {
        let tools = tool_definitions();
        let find = |name: &str| tools.as_array().unwrap().iter().find(|tool| tool["name"] == name).unwrap();
        let update = find("update_prefab_from_source");
        assert_eq!(update["inputSchema"]["required"], json!(["projectId", "sceneId", "expectedRevision", "prefabAssetId"]));
        let create = find("create_prefab")["description"].as_str().unwrap();
        for expected in ["place_asset", "update_prefab_from_source", "own origin", "get_editor_context.prefabs", "place_builtin_prefab"] {
            assert!(create.contains(expected), "create_prefab must explain {expected}");
        }
        assert!(find("get_editor_context")["description"].as_str().unwrap().contains("prefabs"));
        let place = find("place_asset");
        assert!(place["description"].as_str().unwrap().contains("update_prefab_from_source"));
        for field in ["rotation", "scale"] {
            assert_eq!(place["inputSchema"]["properties"][field]["maxItems"], 3, "place_asset varies a copy in one write: {field}");
        }
        let unpack = find("unpack_prefab_instance");
        assert_eq!(unpack["inputSchema"]["required"], json!(["projectId", "sceneId", "expectedRevision", "entityId"]));
        assert_eq!(unpack["inputSchema"]["properties"]["makeSource"]["type"], "boolean");
        // A deleted original must lead to the tool that restores one.
        for name in ["update_prefab_from_source", "delete_entity"] {
            assert!(find(name)["description"].as_str().unwrap().contains("unpack_prefab_instance"), "{name}");
        }
        assert!(find("analyze_performance")["description"].as_str().unwrap().contains("placed Prefab copy"));
        let instructions = mcp_authoring_instructions();
        for expected in ["create_prefab", "update_prefab_from_source", "get_editor_context"] {
            assert!(instructions.contains(expected), "shared guidance must reach MCP clients: {expected}");
        }
    }

    #[test]
    fn scene_view_capture_can_leave_editing_helpers_out_of_one_frame() {
        let tools = tool_definitions();
        let find = |name: &str| tools.as_array().unwrap().iter().find(|tool| tool["name"] == name).unwrap();
        let capture = find("capture_scene_view");
        assert_eq!(capture["inputSchema"]["properties"]["showEditorHelpers"]["type"], "boolean");
        // Optional: a client that omits it keeps receiving the picture it always did.
        assert_eq!(capture["inputSchema"]["required"], json!(["projectId", "sceneId"]));
        let description = capture["description"].as_str().unwrap();
        for expected in ["showEditorHelpers:false", "grid", "gizmo", "selection", "Scene display mode", "returns to what it showed", "editor.gizmo.gridVisible", "INVALID_ARGUMENT"] {
            assert!(description.contains(expected), "capture_scene_view must explain {expected}");
        }
        // The same name means the same thing where a take is recorded.
        assert_eq!(find("set_recording_viewport")["inputSchema"]["properties"]["showEditorHelpers"]["type"], "boolean");
        // The debug clip records what is on screen, so it points at the tools that draw a clean one.
        let debug = find("capture_scene_debug");
        assert!(debug["inputSchema"]["properties"].get("showEditorHelpers").is_none());
        for expected in ["set_recording_viewport", "capture_scene_view"] {
            assert!(debug["description"].as_str().unwrap().contains(expected), "capture_scene_debug must name {expected}");
        }
    }

    #[test]
    fn pbr_material_tool_exposes_all_supported_extensions_and_core_settings() {
        let tools = tool_definitions();
        let material = tools.as_array().expect("tool list").iter()
            .find(|tool| tool.get("name").and_then(Value::as_str) == Some("update_material_asset"))
            .expect("material tool");
        let patch = material.pointer("/inputSchema/properties/patch/properties").expect("patch");
        for field in ["pbrMetallicRoughness", "normalTexture", "occlusionTexture", "emissiveFactor",
            "emissiveTexture", "alphaMode", "alphaCutoff", "doubleSided", "blending", "depthWrite",
            "alphaToCoverage", "vertexColors", "opacityTexture", "opacityChannel", "extensions"] {
            assert!(patch.get(field).is_some(), "missing PBR field: {field}");
        }
        let extensions = patch.pointer("/extensions/properties").expect("extensions");
        for name in ["anisotropy", "clearcoat", "dispersion", "emissive_strength", "ior",
            "iridescence", "sheen", "specular", "transmission", "unlit", "volume"] {
            assert!(extensions.get(format!("KHR_materials_{name}")).is_some(), "missing extension: {name}");
        }
        let mtoon = extensions.pointer("/VRMC_materials_mtoon/properties").expect("MToon properties");
        for field in ["specVersion", "transparentWithZWrite", "shadeColorFactor", "shadeMultiplyTexture",
            "shadingShiftFactor", "shadingToonyFactor", "giEqualizationFactor", "outlineWidthMode",
            "outlineWidthFactor", "outlineWidthMultiplyTexture", "outlineColorFactor", "outlineLightingMixFactor",
            "renderQueueOffsetNumber", "shadingShiftTexture", "matcapFactor", "matcapTexture", "parametricRimColorFactor",
            "rimMultiplyTexture", "rimLightingMixFactor", "parametricRimFresnelPowerFactor", "parametricRimLiftFactor",
            "uvAnimationMaskTexture", "uvAnimationScrollXSpeedFactor", "uvAnimationScrollYSpeedFactor", "uvAnimationRotationSpeedFactor", "extras"] {
            assert!(mtoon.get(field).is_some(), "missing MToon field: {field}");
        }
        assert_eq!(mtoon.pointer("/specVersion/enum"), Some(&json!(["1.0"])));
        assert_eq!(mtoon.pointer("/outlineWidthMode/enum"), Some(&json!(["none", "worldCoordinates", "screenCoordinates"])));
        assert_eq!(patch.pointer("/shadingModel/enum"), Some(&json!(["standard", "mtoon-0.x", "mtoon-1.0"])));
    }

    #[test]
    fn custom_shader_tools_expose_every_uniform_kind_and_variant_setting() {
        let tools = tool_definitions();
        let tools = tools.as_array().expect("tool list");
        let create = tools.iter().find(|tool| tool["name"] == "create_custom_shader").expect("create tool");
        let update = tools.iter().find(|tool| tool["name"] == "update_custom_shader").expect("update tool");
        let read = tools.iter().find(|tool| tool["name"] == "get_custom_shader").expect("read tool");
        let shader = create.pointer("/inputSchema/properties/shader").expect("shader");
        let patch = update.pointer("/inputSchema/properties/patch").expect("patch");
        assert_eq!(shader.get("properties"), patch.get("properties"), "create and update must describe one shader shape");
        assert_eq!(patch.pointer("/minProperties"), Some(&json!(1)));
        assert_eq!(
            shader.pointer("/properties/uniforms/additionalProperties/properties/kind/enum"),
            Some(&json!(["number", "color", "vector", "matrix", "array", "texture", "texture-3d", "texture-cube"]))
        );
        // The sampler options of a texture uniform: mip levels and anisotropy.
        let uniform = shader.pointer("/properties/uniforms/additionalProperties/properties").expect("uniform");
        assert_eq!(uniform.pointer("/generateMipmaps/type"), Some(&json!("boolean")));
        assert_eq!(uniform.pointer("/anisotropy/type"), Some(&json!("integer")));
        assert_eq!(uniform.pointer("/anisotropy/minimum"), Some(&json!(1)));
        assert_eq!(uniform.pointer("/anisotropy/maximum"), Some(&json!(16)));
        for option in ["generateMipmaps", "anisotropy"] {
            let text = uniform.pointer(&format!("/{option}/description")).and_then(Value::as_str).unwrap_or_default();
            assert!(text.contains("Default"), "{option} must say what leaving it out means");
            for tool in [create, update] {
                assert!(tool["description"].as_str().unwrap().contains(option), "{} must mention {option}", tool["name"]);
            }
        }
        // The uniform names the Scene drives, which a client cannot guess.
        for name in ["uWindDirection", "uWindSpeed", "uWindTurbulence", "uSunDirection", "uSunColor", "uSunIntensity", "uAmbientColor", "uAmbientIntensity"] {
            assert!(create["description"].as_str().unwrap().contains(name), "create_custom_shader must name {name}");
        }
        let variant = shader.pointer("/properties/variants/items/properties").expect("variant");
        assert_eq!(variant.pointer("/blending/enum"), Some(&json!(["normal", "additive", "multiply", "subtractive"])));
        assert_eq!(variant.pointer("/frustumCulled/type"), Some(&json!("boolean")));
        // Old callers send neither field, so neither may become required.
        assert_eq!(
            shader.pointer("/properties/variants/items/required"),
            Some(&json!(["name", "defines", "side", "transparent", "depthWrite"]))
        );
        for tool in [create, update, read] {
            let description = tool["description"].as_str().unwrap();
            for word in ["matrix", "array", "texture-3d", "texture-cube", "blending", "frustumCulled"] {
                assert!(
                    tool["name"] == "update_custom_shader" && ["matrix", "array", "texture-3d", "texture-cube"].contains(&word)
                        || description.contains(word),
                    "{} must mention {word}", tool["name"]
                );
            }
        }
        // An AI provider rejects a tool whose parameters carry a condition at the root.
        for tool in [create, update] {
            for key in ["anyOf", "oneOf", "allOf", "not", "enum"] {
                assert!(tool["inputSchema"].get(key).is_none(), "{} has a root {key}", tool["name"]);
            }
        }
    }

    #[test]
    fn material_bulk_tool_exposes_one_atomic_patch_or_field_operation() {
        let tools = tool_definitions();
        let tools = tools.as_array().expect("tool list");
        let single = tools.iter().find(|tool| tool["name"] == "update_material_asset").expect("single material tool");
        let bulk = tools.iter().find(|tool| tool["name"] == "update_material_assets").expect("bulk material tool");
        assert_eq!(single.pointer("/inputSchema/properties/patch"), bulk.pointer("/inputSchema/properties/patch"));
        assert_eq!(bulk.pointer("/inputSchema/properties/assetIds/uniqueItems"), Some(&json!(true)));
        assert_eq!(bulk.pointer("/inputSchema/properties/assetIds/minItems"), Some(&json!(1)));
        assert_eq!(bulk.pointer("/inputSchema/properties/fieldUpdates/items/required"), Some(&json!(["path", "value"])));
        assert_eq!(bulk.pointer("/inputSchema/oneOf"), Some(&json!([
            { "required": ["patch"], "not": { "required": ["fieldUpdates"] } },
            { "required": ["fieldUpdates"], "not": { "required": ["patch"] } }
        ])));
        for field in ["projectId", "sceneId", "expectedRevision", "assetIds"] {
            assert!(bulk["inputSchema"]["required"].as_array().unwrap().contains(&json!(field)));
        }
        assert!(bulk["description"].as_str().unwrap().contains("Edit-only"));
        assert!(single["description"].as_str().unwrap().contains("Edit or Play"));
    }

    /// The allow-list is generated from the TypeScript registry, so its order
    /// follows that table rather than the order schemas happen to be written in
    /// here. What has to hold is that the two describe the same set of tools:
    /// a schema with no allow-list entry can never be called, and an allow-list
    /// entry with no schema is invisible to clients.
    #[test]
    fn tool_list_matches_the_generated_allow_list() {
        let tools = tool_definitions();
        let mut names: Vec<&str> = tools
            .as_array()
            .expect("tool list")
            .iter()
            .filter_map(|tool| tool.get("name").and_then(Value::as_str))
            .collect();
        let schema_count = names.len();
        names.sort_unstable();
        names.dedup();
        assert_eq!(names.len(), schema_count, "a tool schema is declared twice");

        let mut allowed: Vec<&str> = MCP_TOOL_NAMES.to_vec();
        allowed.sort_unstable();
        assert_eq!(names, allowed);
    }

    #[test]
    fn world_authoring_exposes_optional_bounded_budgets_and_cancellation() {
        let tools = tool_definitions();
        let tools = tools.as_array().unwrap();
        let begin = tools.iter().find(|tool| tool["name"] == "begin_world_authoring").unwrap();
        let budget = &begin["inputSchema"]["properties"]["budget"]["properties"];
        for (key, minimum, maximum) in [("maxWrites", 1, 4096), ("maxPasses", 1, 32), ("maxNoProgress", 1, 6),
            ("maxConsecutiveFailures", 1, 6), ("maxElapsedMs", 1000, 3_600_000)] {
            assert_eq!(budget[key]["minimum"], minimum);
            assert_eq!(budget[key]["maximum"], maximum);
        }
        assert_eq!(budget["maxElapsedMs"]["type"], json!(["integer", "null"]));
        assert!(begin["description"].as_str().unwrap().contains("no elapsed-time limit"));
        assert!(!begin["inputSchema"]["required"].as_array().unwrap().contains(&json!("budget")), "legacy calls remain valid");
        let cancel = tools.iter().find(|tool| tool["name"] == "cancel_world_authoring").unwrap();
        assert!(cancel["description"].as_str().unwrap().contains("Keeps Scene edits"));
        let complete = tools.iter().find(|tool| tool["name"] == "complete_world_authoring").unwrap();
        assert!(complete["description"].as_str().unwrap().contains("exact latest Scene fingerprint"));
    }

    #[test]
    fn chatgpt_plan_and_execution_have_distinct_context_contracts() {
        let tools = tool_definitions();
        let tools = tools.as_array().expect("tool list");
        let find = |name: &str| {
            tools.iter().find(|tool| tool["name"] == name)
                .unwrap_or_else(|| panic!("missing tool: {name}"))
        };
        let generate = find("generate_chatgpt_world");
        let properties = &generate["inputSchema"]["properties"];
        assert_eq!(properties["target"]["enum"], json!(["current", "new"]));
        assert_eq!(properties["target"]["default"], "current");
        assert_eq!(properties["mode"]["enum"], json!(["build", "plan", "goal"]));
        assert_eq!(properties["mode"]["default"], "build");
        let required = generate["inputSchema"]["required"].as_array().unwrap();
        for optional in ["target", "mode", "options", "reasoningEffort", "sessionId"] {
            assert!(!required.contains(&json!(optional)), "{optional} must remain optional");
        }
        assert_eq!(properties["reasoningEffort"]["type"], "string");
        assert_eq!(properties["reasoningEffort"]["enum"],
            json!(["none", "minimal", "low", "medium", "high", "xhigh", "max"]));
        assert!(properties["reasoningEffort"].get("default").is_none(),
            "a capability-aware preference must not become an unconditional schema default");
        assert_eq!(properties["options"]["additionalProperties"], false);
        assert_eq!(generate["inputSchema"]["additionalProperties"], false);

        let apply = find("apply_chatgpt_plan");
        assert_eq!(apply["inputSchema"]["required"],
            json!(["generationId", "projectId", "sceneId", "expectedRevision"]));
        assert_eq!(apply["inputSchema"]["properties"]["expectedRevision"]["minimum"], 0);
        assert_eq!(apply["inputSchema"]["additionalProperties"], false);
        // Cancellation follows the job even if the person left its Scene.
        for name in ["cancel_chatgpt_generation", "get_chatgpt_generation"] {
            let tool = find(name);
            assert_eq!(tool["inputSchema"]["required"], json!(["generationId"]));
            assert_eq!(tool["inputSchema"]["properties"].as_object().unwrap().len(), 1);
            assert_eq!(tool["inputSchema"]["additionalProperties"], false);
        }
    }

    #[test]
    fn persistent_editor_writes_expose_revision_contracts() {
        let tools = tool_definitions();
        let tools = tools.as_array().expect("tool list");
        for name in [
            "import_audio_asset",
            "generate_chatgpt_world",
            "apply_chatgpt_plan",
            "manage_chatgpt_session",
            "revert_chatgpt_generation",
            "set_entity_model",
            "import_texture_asset",
            "update_texture_asset",
            "create_document_asset",
            "update_particle_asset",
            "update_component",
            "remove_component",
            "set_entity_enabled",
            "update_scene_settings",
            "create_prefab",
            "update_prefab_from_source",
            "unpack_prefab_instance",
        ] {
            let tool = tools
                .iter()
                .find(|tool| tool.get("name").and_then(Value::as_str) == Some(name))
                .unwrap_or_else(|| panic!("missing tool: {name}"));
            let required = tool
                .pointer("/inputSchema/required")
                .and_then(Value::as_array)
                .expect("required fields");
            for field in ["projectId", "sceneId", "expectedRevision"] {
                assert!(
                    required
                        .iter()
                        .any(|candidate| candidate.as_str() == Some(field)),
                    "{name} should require {field}"
                );
            }
        }

        let update_component = tools
            .iter()
            .find(|tool| tool.get("name").and_then(Value::as_str) == Some("update_component"))
            .expect("update_component");
        assert_eq!(
            update_component
                .pointer("/inputSchema/properties/patch/minProperties")
                .and_then(Value::as_u64),
            Some(1)
        );
        assert!(
            update_component
                .pointer("/inputSchema/properties/patch/properties/maxDistance")
                .is_some(),
            "update_component should expose Mesh maxDistance"
        );

        let update_scene_settings = tools
            .iter()
            .find(|tool| tool.get("name").and_then(Value::as_str) == Some("update_scene_settings"))
            .expect("update_scene_settings");
        for section in [
            "skybox",
            "fog",
            "ambient",
            "camera",
            "postprocessing",
            "vegetation",
            "editor",
        ] {
            assert_eq!(
                update_scene_settings
                    .pointer(&format!("/inputSchema/properties/{section}/minProperties"))
                    .and_then(Value::as_u64),
                Some(1),
                "{section} should reject an empty patch"
            );
        }
        assert_eq!(
            update_scene_settings
                .pointer("/inputSchema/anyOf")
                .and_then(Value::as_array)
                .map(Vec::len),
            Some(7)
        );
        // The order changes the picture, so an author driving Studio through
        // MCP has to be able to set it rather than only the values it orders.
        assert!(
            update_scene_settings
                .pointer("/inputSchema/properties/postprocessing/properties/order")
                .is_some(),
            "update_scene_settings should expose the post effect layer order"
        );
        for layer in ["ao", "bloom", "grading"] {
            assert!(
                update_scene_settings
                    .pointer(&format!(
                        "/inputSchema/properties/postprocessing/properties/{layer}/properties/enabled"
                    ))
                    .is_some(),
                "update_scene_settings should switch the {layer} post effect layer"
            );
        }
        // Wind drives both the transform-based Wind component and every
        // wind-aware Shader Material, so MCP has to be able to set it.
        assert!(
            update_scene_settings
                .pointer("/inputSchema/properties/vegetation/properties/windDirectionDegrees")
                .is_some(),
            "update_scene_settings should expose the scene wind direction"
        );
        assert!(
            update_scene_settings
                .get("description")
                .and_then(Value::as_str)
                .is_some_and(|description| {
                    description.contains("Edit") && description.contains("Play")
                }),
            "Scene settings should disclose Edit and Play support"
        );

        let import_texture = tools
            .iter()
            .find(|tool| tool.get("name").and_then(Value::as_str) == Some("import_texture_asset"))
            .expect("import_texture_asset");
        assert_eq!(
            import_texture
                .pointer("/inputSchema/properties/sourcePath/maxLength")
                .and_then(Value::as_u64),
            Some(4096)
        );
        let import_audio = tools
            .iter()
            .find(|tool| tool.get("name").and_then(Value::as_str) == Some("import_audio_asset"))
            .expect("import_audio_asset");
        assert_eq!(
            import_audio
                .pointer("/inputSchema/properties/sourcePath/maxLength")
                .and_then(Value::as_u64),
            Some(4096)
        );
        assert!(
            import_audio
                .get("description")
                .and_then(Value::as_str)
                .is_some_and(|description| {
                    description.contains("MP3")
                        && description.contains("WAV")
                        && description.contains("signature")
                        && description.contains("never")
                }),
            "Audio import should disclose validation and response privacy"
        );
        let get_audio = tools
            .iter()
            .find(|tool| tool.get("name").and_then(Value::as_str) == Some("get_audio_asset"))
            .expect("get_audio_asset");
        assert!(
            get_audio
                .get("description")
                .and_then(Value::as_str)
                .is_some_and(|description| {
                    description.contains("project-relative")
                        && description.contains("never returned")
                }),
            "Audio reads should disclose managed metadata and response privacy"
        );
        let update_texture = tools
            .iter()
            .find(|tool| tool.get("name").and_then(Value::as_str) == Some("update_texture_asset"))
            .expect("update_texture_asset");
        assert_eq!(
            update_texture
                .pointer("/inputSchema/properties/patch/minProperties")
                .and_then(Value::as_u64),
            Some(1)
        );
    }

    #[test]
    fn supported_clients_are_allowlisted() {
        assert!(matches!(
            SupportedMcpClient::parse("codex"),
            Some(SupportedMcpClient::Codex)
        ));
        assert!(matches!(
            SupportedMcpClient::parse("claude-desktop"),
            Some(SupportedMcpClient::ClaudeDesktop)
        ));
        assert!(matches!(
            SupportedMcpClient::parse("opencode"),
            Some(SupportedMcpClient::OpenCode)
        ));
        assert!(matches!(
            SupportedMcpClient::parse("cursor"),
            Some(SupportedMcpClient::Cursor)
        ));
        assert!(matches!(
            SupportedMcpClient::parse("antigravity"),
            Some(SupportedMcpClient::Antigravity)
        ));
        assert!(SupportedMcpClient::parse("unknown").is_none());
    }

    #[cfg(windows)]
    #[test]
    fn codex_candidates_cover_supported_windows_install_methods() {
        let local_app_data = Path::new(r"C:\Users\fixture\AppData\Local");
        let candidates = windows_codex_local_app_data_candidates(local_app_data);

        assert!(candidates.contains(
            &local_app_data
                .join("Programs")
                .join("OpenAI")
                .join("Codex")
                .join("bin")
                .join("codex.exe")
        ));
        assert!(candidates.contains(&local_app_data.join("pnpm").join("codex.cmd")));
        assert!(candidates.contains(
            &local_app_data
                .join("Microsoft")
                .join("WinGet")
                .join("Links")
                .join("codex.exe")
        ));
    }

    #[test]
    fn readiness_waits_like_publishing_only_when_it_builds() {
        assert_eq!(
            request_timeout_seconds_for("get_publish_readiness", &json!({"projectId": "p", "sceneId": "s"})),
            MCP_REQUEST_TIMEOUT_SECONDS
        );
        assert_eq!(
            request_timeout_seconds_for("get_publish_readiness", &json!({"verifyBuild": false})),
            MCP_REQUEST_TIMEOUT_SECONDS
        );
        assert_eq!(
            request_timeout_seconds_for("get_publish_readiness", &json!({"verifyBuild": true})),
            request_timeout_seconds("publish_project")
        );
        assert_eq!(
            request_timeout_seconds_for("get_editor_context", &json!({"verifyBuild": true})),
            MCP_REQUEST_TIMEOUT_SECONDS
        );
    }

    #[test]
    fn blender_creation_waits_for_native_build_and_asset_import() {
        assert_eq!(
            request_timeout_seconds("create_blender_model"),
            MCP_LONG_REQUEST_TIMEOUT_SECONDS
        );
        assert_eq!(
            request_timeout_seconds("get_modeling_tools"),
            MCP_REQUEST_TIMEOUT_SECONDS
        );
    }

    #[test]
    fn codex_candidate_selection_skips_a_broken_install() {
        let broken = PathBuf::from("broken-codex");
        let working = PathBuf::from("working-codex");

        assert_eq!(
            select_codex_candidate([broken, working.clone()], |candidate| candidate == working),
            Some(working)
        );
    }

    #[test]
    fn broker_rejects_connections_over_the_bounded_capacity() {
        let state = XriftMcpBrokerState::default();
        let permits: Vec<_> = (0..MCP_MAX_CONCURRENT_CONNECTIONS)
            .map(|_| state.connections.try_acquire().expect("connection permit"))
            .collect();

        assert!(state.connections.try_acquire().is_err());
        drop(permits);
        assert!(state.connections.try_acquire().is_ok());
    }

    #[tokio::test]
    async fn broker_serializes_editor_requests() {
        let state = XriftMcpBrokerState::default();
        let _first_request = state.request_lock.lock().await;

        assert!(
            tokio::time::timeout(Duration::from_millis(10), state.request_lock.lock())
                .await
                .is_err()
        );
    }

    #[test]
    fn editor_heartbeat_expires_after_the_lease_window() {
        let heartbeat = 100;

        assert!(editor_heartbeat_is_fresh(
            heartbeat,
            heartbeat + MCP_EDITOR_HEARTBEAT_TIMEOUT_MILLISECONDS
        ));
        assert!(!editor_heartbeat_is_fresh(
            heartbeat,
            heartbeat + MCP_EDITOR_HEARTBEAT_TIMEOUT_MILLISECONDS + 1
        ));
        assert!(!editor_heartbeat_is_fresh(0, heartbeat));
    }

    #[test]
    fn claude_registration_separates_the_stdio_command_from_cli_options() {
        let arguments = registration_arguments(
            SupportedMcpClient::ClaudeCode,
            Path::new("xrift-studio-mcp"),
            Path::new("rendezvous.json"),
        )
        .expect("Claude Code registration arguments");
        assert_eq!(
            arguments,
            vec![
                "mcp",
                "add",
                "--scope",
                "user",
                MCP_SERVER_NAME,
                "--",
                "xrift-studio-mcp",
                "--rendezvous",
                "rendezvous.json",
            ]
        );
    }

    #[test]
    fn claude_desktop_registration_preserves_existing_settings() {
        let config = json!({
            "preferences": { "theme": "dark" },
            "mcpServers": {
                "existing-server": {
                    "command": "existing-command"
                }
            }
        });
        let merged = merge_mcp_servers_config(
            config,
            Path::new("xrift-studio-mcp"),
            Path::new("rendezvous.json"),
            "Claude Desktop",
        )
        .expect("merge Claude Desktop config");

        assert_eq!(merged.pointer("/preferences/theme"), Some(&json!("dark")));
        assert_eq!(
            merged.pointer("/mcpServers/existing-server/command"),
            Some(&json!("existing-command"))
        );
        assert_eq!(
            merged.pointer("/mcpServers/xrift-studio/command"),
            Some(&json!("xrift-studio-mcp"))
        );
        assert_eq!(
            merged.pointer("/mcpServers/xrift-studio/args"),
            Some(&json!(["--rendezvous", "rendezvous.json"]))
        );
    }

    #[test]
    fn cursor_registration_preserves_existing_servers() {
        let config = json!({
            "mcpServers": {
                "existing-server": { "command": "existing-command" }
            }
        });
        let merged = merge_mcp_servers_config(
            config,
            Path::new("xrift-studio-mcp"),
            Path::new("rendezvous.json"),
            "Cursor",
        )
        .expect("merge Cursor config");

        assert_eq!(
            merged.pointer("/mcpServers/existing-server/command"),
            Some(&json!("existing-command"))
        );
        assert_eq!(
            merged.pointer("/mcpServers/xrift-studio/command"),
            Some(&json!("xrift-studio-mcp"))
        );
    }

    #[test]
    fn antigravity_registration_preserves_existing_servers() {
        let config = json!({
            "mcpServers": {
                "existing-server": { "command": "existing-command" }
            }
        });
        let merged = merge_mcp_servers_config(
            config,
            Path::new("xrift-studio-mcp"),
            Path::new("rendezvous.json"),
            "Antigravity",
        )
        .expect("merge Antigravity config");

        assert_eq!(
            merged.pointer("/mcpServers/existing-server/command"),
            Some(&json!("existing-command"))
        );
        assert_eq!(
            merged.pointer("/mcpServers/xrift-studio/command"),
            Some(&json!("xrift-studio-mcp"))
        );
    }

    #[test]
    fn opencode_registration_uses_local_command_array_and_preserves_settings() {
        let config = json!({
            "$schema": "https://opencode.ai/config.json",
            "mcp": {
                "existing-server": { "type": "remote", "url": "https://example.com/mcp" }
            }
        });
        let merged = merge_opencode_config(
            config,
            Path::new("xrift-studio-mcp"),
            Path::new("rendezvous.json"),
        )
        .expect("merge OpenCode config");

        assert_eq!(
            merged.pointer("/$schema"),
            Some(&json!("https://opencode.ai/config.json"))
        );
        assert_eq!(
            merged.pointer("/mcp/existing-server/url"),
            Some(&json!("https://example.com/mcp"))
        );
        assert_eq!(
            merged.pointer("/mcp/xrift-studio/type"),
            Some(&json!("local"))
        );
        assert_eq!(
            merged.pointer("/mcp/xrift-studio/command"),
            Some(&json!([
                "xrift-studio-mcp",
                "--rendezvous",
                "rendezvous.json"
            ]))
        );
        assert_eq!(
            merged.pointer("/mcp/xrift-studio/enabled"),
            Some(&json!(true))
        );
    }

    #[test]
    fn mcp_server_update_preserves_custom_xrift_settings() {
        let config = json!({
            "preferences": { "theme": "dark" },
            "mcpServers": {
                "existing-server": { "command": "existing-command" },
                "xrift-studio": {
                    "command": "old-sidecar",
                    "args": ["--rendezvous", "old-rendezvous.json"],
                    "env": { "XRIFT_TEST_OPTION": "custom-value" },
                    "timeout": 45000,
                    "disabled": false
                }
            }
        });
        let merged = merge_mcp_servers_config(
            config.clone(),
            Path::new("new-sidecar"),
            Path::new("new-rendezvous.json"),
            "Cursor",
        )
        .expect("update existing MCP registration");
        let mut expected = config;
        expected["mcpServers"]["xrift-studio"]["command"] = json!("new-sidecar");
        expected["mcpServers"]["xrift-studio"]["args"] =
            json!(["--rendezvous", "new-rendezvous.json"]);

        assert_eq!(merged, expected);
    }

    #[test]
    fn opencode_manual_update_preserves_custom_settings_and_enables_registration() {
        let config = json!({
            "$schema": "https://opencode.ai/config.json",
            "mcp": {
                "existing-server": { "type": "remote", "url": "https://example.com/mcp" },
                "xrift-studio": {
                    "type": "local",
                    "command": ["old-sidecar", "--rendezvous", "old-rendezvous.json"],
                    "enabled": false,
                    "environment": { "XRIFT_TEST_OPTION": "custom-value" },
                    "timeout": 45000
                }
            }
        });
        assert!(!opencode_registration_enabled(&config));
        let status = client_update_status(
            SupportedMcpClient::OpenCode,
            opencode_registration_enabled(&config),
        );
        let serialized = serde_json::to_value(status).expect("serialize disabled registration");
        assert_eq!(serialized["registered"], json!(true));
        assert_eq!(serialized["needsUpdate"], json!(true));
        assert_eq!(serialized["autoUpdateAllowed"], json!(false));

        let merged = merge_opencode_config(
            config.clone(),
            Path::new("new-sidecar"),
            Path::new("new-rendezvous.json"),
        )
        .expect("manually update OpenCode registration");
        let mut expected = config;
        expected["mcp"]["xrift-studio"]["command"] =
            json!(["new-sidecar", "--rendezvous", "new-rendezvous.json"]);
        expected["mcp"]["xrift-studio"]["enabled"] = json!(true);

        assert_eq!(merged, expected);
        assert!(opencode_registration_enabled(&merged));
    }

    #[test]
    fn client_auto_update_status_respects_opencode_enabled_setting() {
        for enabled in [None, Some(true), Some(false)] {
            let mut config = json!({
                "mcp": {
                    "xrift-studio": {
                        "type": "local",
                        "command": ["old-sidecar"]
                    }
                }
            });
            if let Some(enabled) = enabled {
                config["mcp"]["xrift-studio"]["enabled"] = json!(enabled);
            }
            let status = client_update_status(
                SupportedMcpClient::OpenCode,
                opencode_registration_enabled(&config),
            );
            assert_eq!(status.auto_update_allowed, enabled.unwrap_or(true));
        }
        assert!(!opencode_registration_enabled(&json!({
            "mcp": {
                "xrift-studio": { "type": "remote", "url": "https://example.com/mcp" }
            }
        })));
        assert!(client_update_status(SupportedMcpClient::Codex, true).auto_update_allowed);
        assert!(
            client_status(SupportedMcpClient::Cursor, true, false, "登録できます")
                .auto_update_allowed
        );
    }

    #[test]
    fn limited_line_discards_an_oversized_message_and_recovers() {
        let mut input = vec![b'x'; 9];
        input.extend_from_slice(b"\n{}\n");
        let mut reader = Cursor::new(input);

        assert!(matches!(
            read_limited_line(&mut reader, 8).expect("oversized line"),
            LimitedLine::TooLarge
        ));
        match read_limited_line(&mut reader, 8).expect("next line") {
            LimitedLine::Line(line) => assert_eq!(line, b"{}\n"),
            _ => panic!("expected the next bounded line"),
        }
        assert!(matches!(
            read_limited_line(&mut reader, 8).expect("end of input"),
            LimitedLine::Eof
        ));
    }

    #[test]
    fn token_hex_encoding_has_a_stable_width() {
        assert_eq!(
            bytes_to_hex(&[0x00, 0x0f, 0x10, 0xff]),
            "000f10ff".to_string()
        );
    }

    #[test]
    fn registered_command_parser_supports_codex_and_claude_output() {
        let codex = b"xrift-studio\n  enabled: true\n  command: C:\\MCP\\server.exe\n";
        let claude = b"xrift-studio:\n  Scope: User config\n  Command: C:\\MCP\\server.exe\n";

        assert_eq!(
            parse_registered_command(codex),
            Some(PathBuf::from(r"C:\MCP\server.exe"))
        );
        assert_eq!(
            parse_registered_command(claude),
            Some(PathBuf::from(r"C:\MCP\server.exe"))
        );
    }

    #[test]
    fn registration_sidecar_name_changes_with_binary_content() {
        let directory = Path::new("mcp-bin");
        let first = registration_sidecar_destination_for_payload(b"first", directory);
        let second = registration_sidecar_destination_for_payload(b"second", directory);

        assert_ne!(first, second);
        assert_eq!(first.parent(), Some(directory));
        assert!(first
            .file_stem()
            .and_then(OsStr::to_str)
            .is_some_and(|name| name.starts_with("xrift-studio-mcp-")));
    }
}

/// Internal Pi calls share the official Editor dispatcher and its revision,
/// import, validation and persistence rules. The origin never comes from MCP clients.
pub(crate) async fn call_pi_tool(app: &AppHandle, generation_id: &str, tool: &str, arguments: Value, scope: Value, read_only: bool, cancelled: &std::sync::atomic::AtomicBool) -> Result<XriftMcpEditorResponse, String> {
    let state = app.state::<XriftMcpBrokerState>();
    // Reads may overlap. Every mutation shares the official broker's write lock.
    let _guard = if read_only { None } else { Some(state.request_lock.lock().await) };
    if cancelled.load(Ordering::Acquire) { return Err("制作を停止しました".into()); }
    let id = format!("pi-{}-{}", generation_id, MCP_MONOTONIC_START.get_or_init(Instant::now).elapsed().as_nanos());
    let arguments_for_timeout = json!({ "verifyBuild": arguments.get("verifyBuild").cloned().unwrap_or(Value::Null) });
    let (sender, receiver) = oneshot::channel();
    state.pending.lock().await.insert(id.clone(), sender);
    let event = XriftMcpEditorRequestEvent { id: id.clone(), client_name: "Pi".into(), tool: tool.into(), arguments, internal_generation_id: Some(generation_id.into()), internal_scope: Some(scope) };
    let emitted = app.get_webview_window("main").ok_or_else(|| "エディターのウィンドウが見つかりません".to_string())
        .and_then(|window| window.emit(MCP_EVENT_NAME, event).map_err(|_| "エディターへ操作を送れませんでした".to_string()));
    if let Err(error) = emitted { state.pending.lock().await.remove(&id); return Err(error); }
    // Do not abandon an admitted write on cancellation: drain its response first.
    let response = tokio::time::timeout(Duration::from_secs(request_timeout_seconds_for(tool, &arguments_for_timeout)), receiver).await;
    state.pending.lock().await.remove(&id);
    response.map_err(|_| "エディターの処理完了を確認できませんでした。シーンの保存状態を確認してください".to_string())?
        .map_err(|_| "エディターとの接続が終了しました".to_string())
}
