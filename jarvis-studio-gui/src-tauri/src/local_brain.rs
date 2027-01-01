//! Local brain: llama.cpp + Qwen3 Q4_K_M running on the phone itself.
//! Three owner-selectable sizes (12 GB RAM phone): 1.7B light / 4B strong
//! (recommended) / 8B max. Default stays 1.7B so existing installs and the
//! already-downloaded file keep working unchanged.
//!
//! Hybrid rule (JS side, `src/brain/localBrain.ts` + `ask.ts`): plain chat
//! turns go to this local model first — no keys, no quota, no internet — and
//! the cloud ladder is the backup. Tool turns stay cloud-first (a 1.7B model
//! is not trusted with the phone), with this model as the last resort when
//! every cloud route is exhausted.
//!
//! The model file (~1.28 GB) is NOT in the APK. It downloads once, on the
//! owner's explicit tap in Settings, into the app data dir, and stays there
//! across updates. Nothing here runs until that file exists.

use serde::Serialize;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

pub const MODEL_FILE: &str = "Qwen_Qwen3-1.7B-Q4_K_M.gguf";
pub const MODEL_URL: &str =
    "https://huggingface.co/bartowski/Qwen_Qwen3-1.7B-GGUF/resolve/main/Qwen_Qwen3-1.7B-Q4_K_M.gguf";
/// Below this the file is a truncated download, not a model.
const MODEL_MIN_BYTES: u64 = 900_000_000;

pub struct ModelSpec {
    pub id: &'static str,
    pub file: &'static str,
    pub url: &'static str,
    pub min_bytes: u64,
    pub n_ctx: u32,
    /// Prompt token ceiling (context minus room for the reply).
    pub max_prompt_tokens: usize,
}

/// Qwen3 has no 7B: the ladder is 1.7B -> 4B -> 8B. Sizes are the real
/// bartowski Q4_K_M files: 1.28 GB / 2.50 GB / 5.03 GB. On a 12 GB phone
/// 4B is the sweet spot (~4.5 GiB at 8k context); 8B fits (~6.8 GiB at 8k,
/// so it runs at 4k here) but is slower and heats the phone.
pub const MODELS: &[ModelSpec] = &[
    ModelSpec {
        id: "qwen3-1.7b",
        file: MODEL_FILE,
        url: MODEL_URL,
        min_bytes: MODEL_MIN_BYTES,
        n_ctx: 4096,
        max_prompt_tokens: 3500,
    },
    ModelSpec {
        id: "qwen3-4b",
        file: "Qwen_Qwen3-4B-Instruct-2507-Q4_K_M.gguf",
        url: "https://huggingface.co/bartowski/Qwen_Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen_Qwen3-4B-Instruct-2507-Q4_K_M.gguf",
        min_bytes: 2_100_000_000,
        n_ctx: 8192,
        max_prompt_tokens: 7000,
    },
    ModelSpec {
        id: "qwen3-8b",
        file: "Qwen_Qwen3-8B-Q4_K_M.gguf",
        url: "https://huggingface.co/bartowski/Qwen_Qwen3-8B-GGUF/resolve/main/Qwen_Qwen3-8B-Q4_K_M.gguf",
        min_bytes: 4_400_000_000,
        n_ctx: 4096,
        max_prompt_tokens: 3500,
    },
];

pub fn model_spec(id: Option<&str>) -> &'static ModelSpec {
    MODELS
        .iter()
        .find(|m| Some(m.id) == id)
        .unwrap_or(&MODELS[0])
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalModelStatus {
    pub id: String,
    pub present: bool,
    pub bytes: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalBrainStatus {
    /// Native llama.cpp is compiled in (Android builds).
    pub available: bool,
    /// Selected model (the one status/download/chat act on).
    pub model_id: String,
    pub model_present: bool,
    pub model_bytes: u64,
    pub downloading: bool,
    pub download_done: u64,
    pub download_total: u64,
    /// Every selectable model and whether its file is already on the phone.
    pub models: Vec<LocalModelStatus>,
}

#[derive(serde::Deserialize)]
pub struct LocalMessage {
    pub role: String,
    pub content: String,
}

fn model_path(app: &AppHandle, spec: &ModelSpec) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("app data dir: {e}"))?;
    Ok(dir.join("models").join(spec.file))
}

fn model_bytes(app: &AppHandle, spec: &ModelSpec) -> u64 {
    model_path(app, spec)
        .ok()
        .and_then(|p| std::fs::metadata(p).ok())
        .map(|m| m.len())
        .unwrap_or(0)
}

fn status_for(app: &AppHandle, spec: &ModelSpec) -> LocalBrainStatus {
    let bytes = model_bytes(app, spec);
    let (downloading, done, total) = download_progress();
    LocalBrainStatus {
        available: cfg!(target_os = "android"),
        model_id: spec.id.to_string(),
        model_present: bytes >= spec.min_bytes,
        model_bytes: bytes,
        downloading,
        download_done: done,
        download_total: total,
        models: MODELS
            .iter()
            .map(|m| {
                let b = model_bytes(app, m);
                LocalModelStatus {
                    id: m.id.to_string(),
                    present: b >= m.min_bytes,
                    bytes: b,
                }
            })
            .collect(),
    }
}

#[tauri::command]
pub fn local_brain_status(app: AppHandle, model: Option<String>) -> LocalBrainStatus {
    status_for(&app, model_spec(model.as_deref()))
}

#[cfg(target_os = "android")]
mod imp {
    use super::*;
    use std::io::{Read, Write};
    use std::sync::Mutex;

    pub static PROGRESS: Mutex<(bool, u64, u64)> = Mutex::new((false, 0, 0));

    pub fn download(app: AppHandle, spec: &'static ModelSpec) -> Result<LocalBrainStatus, String> {
        {
            let mut p = PROGRESS.lock().map_err(|_| "progress lock")?;
            if p.0 {
                return Err("Модель уже скачивается, босс.".into());
            }
            *p = (true, 0, 0);
        }
        let result = download_inner(&app, spec);
        if let Ok(mut p) = PROGRESS.lock() {
            p.0 = false;
        }
        result?;
        Ok(super::status_for(&app, spec))
    }

    fn download_inner(app: &AppHandle, spec: &ModelSpec) -> Result<(), String> {
        let path = model_path(app, spec)?;
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| format!("mkdir: {e}"))?;
        }
        let part = path.with_extension("gguf.part");
        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(3600))
            .build()
            .map_err(|e| format!("http client: {e}"))?;
        let mut resp = client
            .get(spec.url)
            .send()
            .map_err(|e| format!("download: {e}"))?;
        if !resp.status().is_success() {
            return Err(format!("download: HTTP {}", resp.status()));
        }
        let total = resp.content_length().unwrap_or(0);
        let mut file =
            std::fs::File::create(&part).map_err(|e| format!("create model file: {e}"))?;
        let mut buf = [0u8; 1 << 20];
        let mut done: u64 = 0;
        loop {
            let n = resp
                .read(&mut buf)
                .map_err(|e| format!("download read: {e}"))?;
            if n == 0 {
                break;
            }
            file.write_all(&buf[..n])
                .map_err(|e| format!("write model: {e}"))?;
            done += n as u64;
            if let Ok(mut p) = PROGRESS.lock() {
                *p = (true, done, total);
            }
        }
        file.flush().map_err(|e| format!("flush model: {e}"))?;
        drop(file);
        if done < spec.min_bytes {
            let _ = std::fs::remove_file(&part);
            return Err(format!(
                "Скачивание оборвалось: {done} байт вместо модели. Попробуй ещё раз на Wi-Fi."
            ));
        }
        std::fs::rename(&part, &path).map_err(|e| format!("rename model: {e}"))?;
        Ok(())
    }

    struct Loaded {
        id: &'static str,
        backend: llama_cpp_2::llama_backend::LlamaBackend,
        model: llama_cpp_2::model::LlamaModel,
    }

    static LOADED: Mutex<Option<Loaded>> = Mutex::new(None);

    pub fn chat(
        app: &AppHandle,
        spec: &'static ModelSpec,
        messages: Vec<LocalMessage>,
        max_tokens: u32,
    ) -> Result<String, String> {
        use llama_cpp_2::context::params::LlamaContextParams;
        use llama_cpp_2::llama_batch::LlamaBatch;
        use llama_cpp_2::model::params::LlamaModelParams;
        use llama_cpp_2::sampling::LlamaSampler;
        use std::num::NonZeroU32;

        let path = model_path(app, spec)?;
        if model_bytes(app, spec) < spec.min_bytes {
            return Err("Локальная модель не скачана.".into());
        }
        // Qwen3 ChatML. /no_think keeps the 1.7B from burning the turn on a
        // reasoning block the owner never sees.
        let mut prompt = String::new();
        for m in &messages {
            let role = match m.role.as_str() {
                "system" | "user" | "assistant" => m.role.as_str(),
                _ => "user",
            };
            prompt.push_str(&format!("<|im_start|>{role}\n{}<|im_end|>\n", m.content));
        }
        prompt.push_str("<|im_start|>assistant\n");

        let mut guard = LOADED.lock().map_err(|_| "local brain lock")?;
        // Switching size unloads the old model first: two big models in RAM
        // at once is how a 12 GB phone gets the app killed.
        if guard.as_ref().is_some_and(|l| l.id != spec.id) {
            *guard = None;
        }
        if guard.is_none() {
            let mut backend = llama_cpp_2::llama_backend::LlamaBackend::init()
                .map_err(|e| format!("llama backend: {e}"))?;
            backend.void_logs();
            let model = llama_cpp_2::model::LlamaModel::load_from_file(
                &backend,
                &path,
                &LlamaModelParams::default(),
            )
            .map_err(|e| format!("load model: {e}"))?;
            *guard = Some(Loaded { id: spec.id, backend, model });
        }
        let loaded = guard.as_ref().ok_or("local brain not loaded")?;
        let ctx_params = LlamaContextParams::default()
            .with_n_ctx(NonZeroU32::new(spec.n_ctx))
            .with_n_batch(512)
            // 4 threads = the big cores. All 8 cores lets the slow
            // efficiency cores stretch every step on hybrid ARM.
            .with_n_threads(4)
            .with_n_threads_batch(4);
        let mut ctx = loaded
            .model
            .new_context(&loaded.backend, ctx_params)
            .map_err(|e| format!("llama context: {e}"))?;
        let tokens = loaded
            .model
            .str_to_token(&prompt, llama_cpp_2::model::AddBos::Never)
            .map_err(|e| format!("tokenize prompt: {e}"))?;
        if tokens.is_empty() || tokens.len() > spec.max_prompt_tokens {
            return Err("Запрос слишком длинный для локального мозга.".into());
        }
        let mut batch = LlamaBatch::new(512, 1);
        let last = tokens.len() - 1;
        for (i, token) in tokens.iter().enumerate() {
            batch
                .add(*token, i as i32, &[0], i == last)
                .map_err(|e| format!("batch: {e}"))?;
            if batch.n_tokens() == 512 {
                ctx.decode(&mut batch).map_err(|e| format!("decode: {e}"))?;
                batch.clear();
            }
        }
        if batch.n_tokens() > 0 {
            ctx.decode(&mut batch).map_err(|e| format!("decode: {e}"))?;
        }
        let mut sampler = LlamaSampler::chain_simple([
            LlamaSampler::top_k(20),
            LlamaSampler::top_p(0.8, 1),
            LlamaSampler::temp(0.7),
            LlamaSampler::dist(42),
        ]);
        let mut out_tokens = Vec::new();
        let mut pos = tokens.len() as i32;
        for _ in 0..max_tokens.max(16).min(1024) {
            let token = sampler.sample(&ctx, -1);
            sampler.accept(token);
            if loaded.model.is_eog_token(token) {
                break;
            }
            out_tokens.push(token);
            batch.clear();
            batch
                .add(token, pos, &[0], true)
                .map_err(|e| format!("batch: {e}"))?;
            pos += 1;
            ctx.decode(&mut batch).map_err(|e| format!("decode: {e}"))?;
        }
        let mut bytes = Vec::new();
        for token in out_tokens {
            let mut capacity = 8;
            loop {
                match loaded
                    .model
                    .token_to_piece_bytes(token, capacity, true, None)
                {
                    Ok(piece) => {
                        bytes.extend_from_slice(&piece);
                        break;
                    }
                    Err(llama_cpp_2::TokenToStringError::InsufficientBufferSpace(size)) => {
                        let required = size.checked_neg().ok_or("invalid token piece size")?;
                        capacity = usize::try_from(required)
                            .map_err(|e| format!("token piece size: {e}"))?;
                    }
                    Err(e) => return Err(format!("detokenize response: {e}")),
                }
            }
        }
        Ok(String::from_utf8_lossy(&bytes).trim().to_string())
    }
}

fn download_progress() -> (bool, u64, u64) {
    #[cfg(target_os = "android")]
    {
        imp::PROGRESS.lock().map(|p| *p).unwrap_or((false, 0, 0))
    }
    #[cfg(not(target_os = "android"))]
    {
        (false, 0, 0)
    }
}

#[tauri::command]
pub async fn local_brain_download(
    app: AppHandle,
    model: Option<String>,
) -> Result<LocalBrainStatus, String> {
    #[cfg(target_os = "android")]
    {
        let spec = model_spec(model.as_deref());
        tauri::async_runtime::spawn_blocking(move || imp::download(app, spec))
            .await
            .map_err(|e| format!("download task: {e}"))?
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, model);
        Err("Локальный мозг работает только в Android-сборке.".into())
    }
}

#[tauri::command]
pub async fn local_brain_chat(
    app: AppHandle,
    messages: Vec<LocalMessage>,
    max_tokens: Option<u32>,
    model: Option<String>,
) -> Result<String, String> {
    #[cfg(target_os = "android")]
    {
        let spec = model_spec(model.as_deref());
        tauri::async_runtime::spawn_blocking(move || {
            imp::chat(&app, spec, messages, max_tokens.unwrap_or(512))
        })
        .await
        .map_err(|e| format!("local brain task: {e}"))?
    }
    #[cfg(not(target_os = "android"))]
    {
        let _ = (app, messages, max_tokens, model);
        Err("Локальный мозг работает только в Android-сборке.".into())
    }
}
