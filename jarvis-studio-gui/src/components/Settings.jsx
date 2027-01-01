import { useState, useEffect } from "react";
import { IS_MOBILE } from "../hooks/useAssistant";
import {
  androidPlatform,
  getGrantedFolder,
  pickGrantedFolder,
  requestCalendarPermission,
  requestNotificationAccess,
} from "../brain/platform";
import { modelClassFor } from "../brain/modelPolicy";
import * as quota from "../brain/quota";
import { normalizeWakeSensitivity } from "../brain/platform/wakeword";
import {
  loadSkills,
  parseSkillFile,
  saveSkills,
  MAX_SKILLS,
  MAX_SKILL_FILE_CHARS,
} from "../brain/skillStore";
import Icon from "./Icon";
import EcosystemHealth from "./EcosystemHealth";
import AboutYou from "./AboutYou";
import SetupCheck from "./SetupCheck";
import UpdateSettings from "./UpdateSettings";
import { IntentLogGroup, SelfTestGroup } from "./SelfTest";
import StateMessage from "./StateMessage";
import EventLogSettings from "./EventLogSettings";
import PcToolsSettings from "./PcToolsSettings";
import DeviceLinkSettings from "./DeviceLinkSettings";
import McpSettings from "./McpSettings";
import AlarmClashSetting from "./AlarmClashSetting";
import GestureControls from "./GestureControls";
import VoicePicker from "./VoicePicker";
import { ActionRow, Field, Group, More, Toggle, WIDE_QUERY, Warn } from "./Sheet";
import { useAndroidBack } from "../hooks/useAndroidBack";
import { localBrainStatus, downloadLocalModel, LOCAL_MODELS, selectedLocalModel, selectLocalModel } from "../brain/localBrain";

// Fallback model groups — used only until the backend's per-key discovery arrives
// via sysInfo.available_models (Phase 3), which lists ONLY models the active keys
// can actually serve (Vertex curated / Gemini-key / Groq / local Ollama). Kept
// deliberately tiny; the live discovered list supersedes it.
const FALLBACK_GROUPS = [
  { label: "Авто", opts: [{ value: "auto", label: "Авто — выбирать лучшую модель для каждого запроса" }] },
];

const MOBILE_FALLBACK_GROUPS = [
  { label: "Авто", opts: [{ value: "auto", label: "Авто — выбирать лучшую бесплатную модель" }] },
];

// Settings ▸ Voice ▸ Languages I speak: what speech-to-text listens for (stt.ts
// speechOptions). The values are SPEECH_LANGUAGES there.
const SPEECH_LANGUAGE_OPTS = [
  {
    value: "ru",
    label: "Русский",
    hint: "Речь распознаётся по-русски.",
  },
  {
    value: "en",
    label: "Английский",
    hint: "Речь распознаётся как английская, даже если отдельные слова произнесены иначе.",
  },
  {
    value: "en-hi",
    label: "Английский и хинди",
    hint: "Hinglish записывается латинскими буквами — так, как вы бы его напечатали: «torch on karo aur volume kam karo».",
  },
  {
    value: "auto",
    label: "Любой язык (определять автоматически)",
    hint: "Каждый запрос записывается на языке вашей речи. Мгновенные команды телефона — только на английском; на всё остальное отвечает модель ИИ.",
  },
];

const TTS_OPTS = [
  { value: "piper", label: "Piper — офлайн-нейроголос, бесплатно", short: "Piper" },
  { value: "elevenlabs", label: "ElevenLabs — премиальный облачный сервис, нужен ключ", short: "ElevenLabs" },
  { value: "chirp", label: "Google Chirp 3 HD — за счёт кредитов GCP", short: "Chirp 3 HD" },
  { value: "edge-tts", label: "Edge TTS — онлайн", short: "Edge TTS" },
  { value: "pyttsx3", label: "pyttsx3 — офлайн, роботизированный", short: "pyttsx3" },
  { value: "off", label: "Выкл.", short: "Выкл." },
];

const PROVIDER_NAME = {
  auto: "Авто",
  vertex: "Vertex AI",
  gemini: "Gemini",
  groq: "Groq",
  openrouter: "OpenRouter",
  nvidia: "NVIDIA NIM",
  mistral: "Mistral",
  offline: "Выкл.",
};

// The phone's index: the everyday pages, then the rest folded under one Advanced row.
const MOBILE_SECTIONS = [
  ["", ["voice", "keys", "models", "linked", "interface", "about", "doctor"]],
  ["Дополнительно", ["location", "calendar", "files", "skills", "routing", "gestures", "diagnostics"]],
];
const ADVANCED_IDS = MOBILE_SECTIONS[1][1];

// Local brain (llama.cpp + Qwen3): owner picks the size. 12 GB RAM phone:
// 1.7B light (1.3 GB) / 4B strong (2.5 GB, recommended) / 8B max (5.0 GB,
// slower, heats). Model downloads once per size, then plain chat works
// offline with no keys. Cloud stays backup / tool driver.
function LocalBrainGroup() {
  const [st, setSt] = useState(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState(() => selectedLocalModel());
  useEffect(() => {
    let live = true;
    const tick = async () => {
      const s = await localBrainStatus(true);
      if (live) setSt(s);
    };
    tick();
    const id = setInterval(tick, 3000);
    return () => { live = false; clearInterval(id); };
  }, [sel]);
  if (!st?.available) return null;
  const pct = st.downloadTotal ? Math.round((st.downloadDone / st.downloadTotal) * 100) : 0;
  const present = (id) => st.models?.find((m) => m.id === id)?.present;
  return (
    <Group title="Локальный мозг">
      <div className="sp-field">
        <div className="sp-desc">
          Обычный чат сначала использует эту модель на телефоне. Облачные API остаются резервом; фото и задачи с инструментами могут потребовать облако. Модель скачивается один раз и работает без ключей и интернета.
        </div>
        {LOCAL_MODELS.map((m) => (
          <button
            key={m.id}
            type="button"
            disabled={st.downloading}
            aria-pressed={sel === m.id}
            onClick={() => { selectLocalModel(m.id); setSel(m.id); }}
          >
            {sel === m.id ? "● " : "○ "}{m.title} · {m.sizeGb} · {m.note}{present(m.id) ? " · уже на телефоне" : ""}
          </button>
        ))}
        {st.downloading && <div className="sp-desc">Скачивание: {pct}%</div>}
        {err && <Warn>{err}</Warn>}
        {!present(sel) && (
          <button
            type="button"
            disabled={st.downloading}
            onClick={async () => {
              setErr("");
              try { setSt(await downloadLocalModel(sel)); }
              catch (e) { setErr(String(e?.message ?? e)); }
            }}
          >
            {st.downloading ? "Скачивается…" : "Скачать выбранный мозг"}
          </button>
        )}
        {present(sel) && <div className="sp-desc">Выбранный мозг на телефоне и работает.</div>}
      </div>
    </Group>
  );
}

const isGemini = (m) => /^(gemini|gemma)/i.test(m || "");

/* ── Building blocks (shared ones live in Sheet.jsx) ─────────────────────────── */

/** Two-click Remove for a saved key (the first click arms, the second deletes). */
function RemoveKey({ name, configured, onSave }) {
  const [armed, setArmed] = useState(false);
  if (!configured) return null;
  return (
    <button
      type="button"
      className={`key-remove ${armed ? "key-remove--armed" : ""}`}
      onClick={() => {
        if (!armed) return setArmed(true);
        setArmed(false);
        onSave({ [name]: "" }); // an empty value deletes the stored secret
      }}
      onBlur={() => setArmed(false)}
      title="Удалить сохранённый ключ"
    >
      {armed ? "Подтвердить удаление" : "Удалить"}
    </button>
  );
}

/** A secret: name, whether one is stored, and a write-only field to replace it. */
function KeyField({
  label,
  note,
  configured,
  status,
  value,
  onChange,
  placeholder,
  multiline,
  removeName,
  onSave,
}) {
  const Input = multiline ? "textarea" : "input";
  return (
    <div className="sp-field sp-key">
      <div className="sp-key-hd">
        <span className="sp-label">{label}</span>
        <span className={`sp-lamp ${configured ? "sp-lamp--on" : ""}`}>
          {status || (configured ? "Подключено" : "Не задано")}
        </span>
        {removeName && <RemoveKey name={removeName} configured={configured} onSave={onSave} />}
      </div>
      {note && <div className="sp-desc">{note}</div>}
      <Input
        className="sp-input sp-mono"
        type={multiline ? undefined : "password"}
        rows={multiline ? 2 : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={configured ? "Сохранено. Вставьте новый ключ для замены" : placeholder}
        autoComplete="off"
        spellCheck={false}
      />
    </div>
  );
}

/* ── Routing + quota readouts ──────────────────────────────────────────────── */

/**
 * Free-tier route health.
 *
 * JARVIS benches a model+key after a 429 and skips it until it recovers, which is
 * what stops the free tier dead-ending on rate limits. Without this panel that is
 * entirely invisible: "I've used up the free quota, back in about 4 minutes" is
 * unverifiable, and a route benched for a day off one bad window has no way back
 * short of re-saving your keys. Read-only apart from the reset.
 */
function QuotaPanel() {
  const [snap, setSnap] = useState(() => quota.snapshot());
  // Countdowns go stale on their own, so re-read while the panel is open.
  useEffect(() => {
    const t = setInterval(() => setSnap(quota.snapshot()), 5000);
    return () => clearInterval(t);
  }, []);

  const benched = snap.benched ?? [];
  const remaining = Object.entries(snap.remaining ?? {});

  const label = (s) => {
    if (s < 60) return `${s}s`;
    if (s < 3600) return `${Math.round(s / 60)} min`;
    if (s < 86400) return `${Math.round(s / 3600)}h`;
    return "завтра";
  };

  return (
    <Group title="Ограничения частоты">
      <div className="sp-field">
        {benched.length === 0 ? (
          <div className="sp-status">
            <span className="sp-lamp sp-lamp--on">Все маршруты доступны</span>
          </div>
        ) : (
          <>
            <div className="sp-status">
              <span className="sp-lamp sp-lamp--warn">
                {benched.length} ожидают после ограничения частоты
              </span>
              <button
                type="button"
                className="sp-btn sp-btn--quiet"
                onClick={() => {
                  quota.clear();
                  setSnap(quota.snapshot());
                }}
              >
                Очистить всё
              </button>
            </div>
            <div className="sp-table">
              {benched.map((b) => (
                <div className="quota-row" key={`${b.route}`}>
                  <span className="quota-route">{b.route.split("\u001f").join(" / ")}</span>
                  <span className="quota-eta">Доступен через {label(b.secondsLeft)}</span>
                </div>
              ))}
            </div>
          </>
        )}
        {remaining.length > 0 && (
          <div className="sp-desc">
            Осталось по данным провайдеров:{" "}
            {remaining.map(([k, v]) => `${k.split("\u001f").pop()} ${v}`).join(", ")}
          </div>
        )}
        <More>
          Маршрут — это одна модель с одним ключом. При достижении лимита JARVIS временно
          приостанавливает этот маршрут и использует следующий. Очистка помогает только после
          устранения причины.
        </More>
      </div>
    </Group>
  );
}

/**
 * Smart routing (brain/modelRanker.ts). Every model the keys reach is ranked from
 * benchmarks (an LLM with Google Search only estimates the ones the catalog lacks);
 * each request goes to the weakest model that is still good enough, falling through
 * to the next on failure. Re-ranked on its own whenever a key is added or removed.
 */
const TIER_LABEL = { fast: "Быстрый", mid: "Повседневный", flagship: "Флагманский" };
const SOURCE_LABEL = { benchmark: "Бенчмарк", llm: "Оценка", guess: "Без оценки" };

function RoutingSection({ routing, onRerank }) {
  const r = routing || {};
  const models = r.models || [];
  const c = r.counts || {};
  return (
    <Group title="Ранжирование моделей">
      <div className="sp-field">
        <div className="sp-status">
          <span className={`sp-lamp ${models.length ? "sp-lamp--on" : ""}`}>
            {r.in_progress
              ? "Ранжирование…"
              : models.length
                ? `${models.length} моделей ранжировано`
                : "Ещё не ранжировано"}
          </span>
          {onRerank && (
            <button
              type="button"
              className="sp-btn sp-btn--quiet"
              disabled={!!r.in_progress}
              onClick={onRerank}
              title="Повторно прочитать модели всех провайдеров и снова найти данные бенчмарков для моделей без оценки"
            >
              {r.in_progress ? "Ранжирование…" : "Ранжировать заново"}
            </button>
          )}
        </div>
        {/* The last ranking run's own outcome already carries the counts, so it
            replaces the computed summary instead of repeating it. */}
        {models.length === 0 && !r.in_progress ? (
          <div className="sp-desc">
            JARVIS ранжирует модели, когда получает их список. До этого используются встроенные
            уровни Gemini и Groq.
          </div>
        ) : (
          !r.in_progress && (
            <div className="sp-desc">
              {r.last_result ||
                `${c.benchmark || 0} из ${models.length} оценены по бенчмаркам` +
                  (c.llm ? `, ${c.llm} оценены` : "") +
                  (c.guess ? `, ${c.guess} пока без оценки` : "") +
                  "."}
            </div>
          )
        )}
      </div>
      {models.length > 0 && (
        <div className="route-list">
          {models.map((m, i) => (
            <div className="route-row" key={`${m.provider}/${m.model}`} title={m.basis || ""}>
              <span className="route-n">{i + 1}</span>
              <span className="route-id">{m.model}</span>
              <span className={`route-tier route-tier--${m.tier}`}>
                {TIER_LABEL[m.tier] || m.tier}
              </span>
              <span className="route-score">{m.score}</span>
              <span className={`route-note route-src--${m.source}`}>
                {m.provider}, {(SOURCE_LABEL[m.source] || m.source).toLowerCase()}
                {m.basis ? ` (${m.basis})` : ""}
                {!m.tools ? ". Только чат, вызов инструментов недоступен" : ""}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="sp-field">
        <More>
          Каждый запрос получает самый слабый подходящий уровень: быстрый чат — «Быстрый», обычные
          команды — «Повседневный», сложные рассуждения — «Флагманский». Если модель не отвечает
          или достигает ограничения частоты, её заменяет следующая, затем более сильные и слабые уровни.
          Ранжирование обновляется автоматически при добавлении или удалении ключа.
          <br />
          <br />
          Оценки взяты из снимка Artificial Analysis Intelligence Index ({r.catalog ||
            "benchmark"}). Модели, которых там нет, оценивает {r.estimated_by || "LLM"} с помощью
          поиска Google после нажатия «Ранжировать заново».
        </More>
      </div>
    </Group>
  );
}

/* ── Settings ──────────────────────────────────────────────────────────────── */

export default function Settings({
  updater,
  initialPage, // open on this page (the home screen's Status rows link straight in)
  sysInfo,
  onClose,
  onSave,
  onSetLocation,
  onRefreshModels,
  onRerankModels,
  onRepairSetup,
  onSelfTest,
  onOpenCustomize,
  gestureControls,
  onOpenHandsFree,
  pcState,
  pcVersion,
  pcTools,
  deviceLink,
  mcp,
  tasks,
  onPair,
}) {
  // Re-discover models when the panel opens so the dropdown is current (e.g. a
  // local Ollama model pulled since launch, or a key just added in another client).
  // Cheap — the backend skips the network when credentials are unchanged.
  useEffect(() => {
    onRefreshModels && onRefreshModels();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once per open, not per sysInfo change

  // ponytail: read once on open; resizing across the breakpoint mid-session keeps the first layout.
  const [wide] = useState(() => window.matchMedia?.(WIDE_QUERY).matches ?? false);
  const [page, setPage] = useState(initialPage || (wide ? "models" : null));
  const [query, setQuery] = useState(""); // the index's search box, as on the desktop
  const [advancedOpen, setAdvancedOpen] = useState(
    () => IS_MOBILE && ADVANCED_IDS.includes(initialPage),
  );

  // With unsaved edits the first close (Back, Esc, ✕ or a tap outside) only warns, so a
  // stray tap can't throw away a pasted key (as on the desktop). `requestClose` is
  // declared below, where `dirty` is known; these handlers only run after render.
  const [closeArmed, setCloseArmed] = useState(false);

  // Android back: leave the page first, then close Settings.
  useAndroidBack(true, () => (!wide && page ? setPage(null) : requestClose()));

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && requestClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Prefer the backend's per-key discovered list; fall back to the curated set
  // until it lands. Both share the {label, opts:[{value,label}]} shape.
  const modelGroups =
    Array.isArray(sysInfo.available_models) && sysInfo.available_models.length
      ? sysInfo.available_models
      : IS_MOBILE
        ? MOBILE_FALLBACK_GROUPS
        : FALLBACK_GROUPS;
  const allValues = modelGroups.flatMap((g) =>
    g.opts.filter((o) => o.selectable !== false).map((o) => o.value),
  );
  // Local (Ollama) models discovered by the backend — the offline-mode picker.
  const localOpts = modelGroups.find((g) => g.kind === "local")?.opts ?? [];
  // "" means no override, which the brain treats exactly like "auto".
  const [model, setModel] = useState((sysInfo.model_override ?? sysInfo.model) || "auto");
  // Провайдер EDITION: vertex | gemini | groq (| offline on desktop). Keep the
  // reported mode verbatim — coercing vertex→gemini silently kicked mobile users
  // off their Vertex AI (GCP credit) tier every time they saved Settings.
  const [providerMode, setProviderMode] = useState(
    sysInfo.provider_mode || (IS_MOBILE ? "auto" : "groq"),
  );
  const [wakeWordOn, setWakeWordOn] = useState(sysInfo.wake_word !== false);
  const [ttsVoice, setTtsVoice] = useState(sysInfo.tts_voice ?? "");
  const [speechLanguages, setSpeechLanguages] = useState(sysInfo.speech_languages || "ru");
  const [handsFreeOn, setHandsFreeOn] = useState(sysInfo.hands_free === true);
  const [wakeSensitivity, setWakeSensitivity] = useState(
    normalizeWakeSensitivity(sysInfo.wake_sensitivity),
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [autoSwitch, setAutoSwitch] = useState(sysInfo.auto_switch_models !== false);
  const [offlineModel, setOfflineModel] = useState(sysInfo.offline_model ?? "");
  const [ollamaUrl, setOllamaUrl] = useState(sysInfo.ollama_url ?? "http://localhost:11434");
  const [locInput, setLocInput] = useState("");
  const [grantedFolder, setGrantedFolderState] = useState(() => getGrantedFolder());
  const chooseFolder = async () => {
    const res = await pickGrantedFolder();
    if (res.ok && res.folder) setGrantedFolderState(res.folder);
  };
  const pinnedLoc = sysInfo.manual_location; // {lat,lon,label} or null = automatic
  const pinLocation = () => {
    const p = locInput.trim();
    if (p && onSetLocation) {
      onSetLocation({ place: p });
      setLocInput("");
    }
  };
  const [tts, setTts] = useState(sysInfo.tts ?? "piper");
  const [dirs, setDirs] = useState(sysInfo.allowed_dirs ?? []);
  const [newDir, setNewDir] = useState("");
  const [storageDir, setStorageDir] = useState(sysInfo.storage_dir ?? "");
  const [vertexSaJson, setVertexSaJson] = useState("");
  const [groqKey, setGroqKey] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [openrouterKey, setOpenrouterKey] = useState("");
  const [mistralKey, setMistralKey] = useState("");
  const [nvidiaKey, setNvidiaKey] = useState("");
  const [tavilyKey, setTavilyKey] = useState("");
  const [keenableKey, setKeenableKey] = useState("");
  const [elevenKey, setElevenKey] = useState("");
  const [mapsKey, setMapsKey] = useState("");
  const [sysAlerts, setSysAlerts] = useState(!!sysInfo.system_alerts);
  const [calendarSync, setCalendarSync] = useState(sysInfo.calendar_sync !== false);
  const [pcCommands, setPcCommands] = useState(sysInfo.pc_commands !== false);
  const [waMode, setWaMode] = useState(sysInfo.wa_mode || "off");
  const [waAllowed, setWaAllowed] = useState(sysInfo.wa_allowed || "");
  const [telegramOn, setTelegramOn] = useState(sysInfo.telegram_on === true);
  const [telegramAllowed, setTelegramAllowed] = useState(sysInfo.telegram_allowed || "");
  const [bgAnswer, setBgAnswer] = useState(sysInfo.bg_answer === true);
  const [telegramToken, setTelegramToken] = useState("");
  const [autopilotModel, setAutopilotModel] = useState(sysInfo.autopilot_model ?? "");
  const [autopilotThinking, setAutopilotThinking] = useState(
    (sysInfo.autopilot_thinking ?? -1) === 0 ? "off" : "dynamic",
  );
  const [autopilotVision, setAutopilotVision] = useState(sysInfo.autopilot_vision !== false);
  const [ovlEnabled, setOvlEnabled] = useState(sysInfo.overlay?.enabled !== false);
  const [ovlApps, setOvlApps] = useState(sysInfo.overlay?.apps ?? []);
  // Preserve whatever mode is in effect (it can be changed by voice via
  // set_overlay) so saving Settings doesn't silently reset it to "except".
  const [ovlMode] = useState(sysInfo.overlay?.mode ?? "except");
  const [newApp, setNewApp] = useState("");
  const [skills, setSkills] = useState(() => loadSkills());
  const [skillMessage, setSkillMessage] = useState("");
  const [importingSkill, setImportingSkill] = useState(false);

  const importSkill = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setImportingSkill(true);
    try {
      if (file.size > MAX_SKILL_FILE_CHARS * 4) throw new Error("Файл навыка слишком большой.");
      const imported = parseSkillFile(file.name, await file.text());
      const current = loadSkills();
      if (current.length >= MAX_SKILLS) throw new Error("Достигнут предел в 50 навыков.");
      const next = [...current, imported];
      saveSkills(next);
      setSkills(next);
      setSkillMessage(`Навык «${imported.name}» импортирован. Проверьте инструкции и включите его при необходимости.`);
    } catch (error) {
      setSkillMessage(error?.message || "Не удалось импортировать этот навык.");
    } finally {
      input.value = "";
      setImportingSkill(false);
    }
  };

  const changeSkills = (next) => {
    try {
      saveSkills(next);
      setSkills(next);
      setSkillMessage("Библиотека навыков сохранена.");
    } catch (error) {
      setSkillMessage(error?.message || "Не удалось сохранить библиотеку навыков.");
    }
  };

  const addApp = () => {
    const a = newApp
      .trim()
      .toLowerCase()
      .replace(/\.exe$/, "");
    if (a && !ovlApps.includes(a)) setOvlApps([...ovlApps, a]);
    setNewApp("");
  };
  const removeApp = (a) => setOvlApps(ovlApps.filter((x) => x !== a));

  const addDir = () => {
    const d = newDir.trim().replace(/^["']|["']$/g, "");
    if (d && !dirs.includes(d)) setDirs([...dirs, d]);
    setNewDir("");
  };
  const removeDir = (d) => setDirs(dirs.filter((x) => x !== d));

  const buildCfg = () => {
    // Image models are intentionally not chat models. A hand-typed image id must
    // not sneak around the disabled entry in the model picker.
    const chatModel = modelClassFor(model) === "image" ? "auto" : model;
    const cfg = {
      model_override: chatModel,
      tts,
      allowed_dirs: dirs,
      system_alerts: sysAlerts,
      calendar_sync: calendarSync,
      overlay: { enabled: ovlEnabled, mode: ovlMode, apps: ovlApps },
      autopilot_model: autopilotModel.trim(),
      autopilot_thinking: autopilotThinking === "off" ? 0 : -1,
      autopilot_vision: autopilotVision,
      provider_mode: providerMode,
    };
    cfg.auto_switch_models = autoSwitch;
    if (IS_MOBILE) cfg.wake_word = wakeWordOn;
    if (IS_MOBILE) cfg.wake_sensitivity = wakeSensitivity;
    if (IS_MOBILE) cfg.tts_voice = ttsVoice;
    if (IS_MOBILE) cfg.speech_languages = speechLanguages;
    if (IS_MOBILE) cfg.hands_free = handsFreeOn;
    if (IS_MOBILE) {
      cfg.pc_commands = pcCommands;
      cfg.wa_mode = waMode;
      cfg.wa_allowed = waAllowed;
      cfg.telegram_on = telegramOn;
      cfg.telegram_allowed = telegramAllowed;
      cfg.bg_answer = bgAnswer;
      if (telegramToken.trim()) cfg.telegram_bot_token = telegramToken.trim();
    }
    // Offline-only fields — sent just for the offline edition so switching modes
    // doesn't trigger needless model re-discovery.
    if (providerMode === "offline") {
      cfg.offline_model = offlineModel.trim();
      cfg.ollama_url = ollamaUrl.trim();
    }
    if (storageDir.trim()) cfg.storage_dir = storageDir.trim();
    if (vertexSaJson.trim()) cfg.vertex_sa_json = vertexSaJson.trim();
    if (groqKey.trim()) cfg.groq_api_key = groqKey.trim();
    if (geminiKey.trim()) cfg.gemini_api_key = geminiKey.trim();
    if (openrouterKey.trim()) cfg.openrouter_api_key = openrouterKey.trim();
    if (mistralKey.trim()) cfg.mistral_api_key = mistralKey.trim();
    if (nvidiaKey.trim()) cfg.nvidia_api_key = nvidiaKey.trim();
    if (tavilyKey.trim()) cfg.tavily_api_key = tavilyKey.trim();
    if (keenableKey.trim()) cfg.keenable_api_key = keenableKey.trim();
    if (elevenKey.trim()) cfg.elevenlabs_api_key = elevenKey.trim();
    if (mapsKey.trim()) cfg.google_maps_key = mapsKey.trim();
    return cfg;
  };
  const cfgNow = JSON.stringify(buildCfg());
  const [cfgOnOpen] = useState(cfgNow);
  const dirty = cfgNow !== cfgOnOpen;
  function requestClose() {
    if (dirty && !closeArmed) setCloseArmed(true);
    else onClose();
  }

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError("");
    try {
      if ((await onSave(buildCfg())) === false) {
        setSaveError("Не удалось сохранить некоторые настройки. Проверьте предупреждение и повторите попытку.");
        return;
      }
      onRefreshModels && onRefreshModels();
      onClose();
    } catch (error) {
      setSaveError(error?.message || "Не удалось сохранить настройки. Повторите попытку.");
    } finally {
      setSaving(false);
    }
  };

  const geminiSelected = isGemini(model);
  const nativeAudio = /native-audio/.test(model);
  const imageModelSelected = modelClassFor(model) === "image";

  /* ── Pages ── */

  const desktopModelsPage = (
    <>
      <Group title="Провайдер">
        <Field>
          <select
            className="sp-input"
            value={providerMode}
            onChange={(e) => setProviderMode(e.target.value)}
            aria-label="Провайдер ИИ"
          >
            <option value="vertex">Vertex AI — Gemini за счёт кредитов Google Cloud</option>
            <option value="gemini">Ключ Gemini API — Groq как резерв</option>
            <option value="offline">Офлайн — локальная модель Ollama, без облака</option>
          </select>
          {providerMode === "vertex" &&
            (sysInfo.has_vertex_sa ? (
              <div className="sp-desc">
                Оплата идёт с вашего проекта Google Cloud через вход gcloud. Вход обнаружен.
              </div>
            ) : (
              <Warn>
                Вход в gcloud не найден. Выполните <code>gcloud auth application-default login</code>.
              </Warn>
            ))}
          {providerMode === "gemini" &&
            (sysInfo.has_gemini_key ? (
              <div className="sp-desc">Gemini работает с вашим ключом API. Vertex отключён.</div>
            ) : (
              <Warn>Добавьте ключ Gemini в разделе ключей API.</Warn>
            ))}
        </Field>
        {providerMode === "offline" && (
          <>
            <Field
              label="Локальная модель"
              hint="Медленнее и менее мощная, чем облачные уровни. Команды по-прежнему работают."
            >
              <select
                className="sp-input"
                value={offlineModel}
                onChange={(e) => setOfflineModel(e.target.value)}
              >
                <option value="">Авто — первая установленная модель</option>
                {localOpts.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              {localOpts.length === 0 && (
                <Warn>
                  Нет локальных моделей по адресу {ollamaUrl}. Установите Ollama и загрузите модель, например{" "}
                  <code>ollama pull llama3.1</code>.
                </Warn>
              )}
            </Field>
            <Field label="Адрес Ollama">
              <input
                type="text"
                className="sp-input sp-mono"
                value={ollamaUrl}
                onChange={(e) => setOllamaUrl(e.target.value)}
                placeholder="http://localhost:11434"
              />
            </Field>
          </>
        )}
      </Group>

      <Group title="Модель чата">
        <Field>
          <select
            className="sp-input"
            value={allValues.includes(model) ? model : "__custom"}
            onChange={(e) => {
              if (e.target.value !== "__custom") setModel(e.target.value);
            }}
            aria-label="Модель чата"
          >
            {modelGroups.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {g.opts.map((o) => (
                  <option key={o.value} value={o.value} disabled={o.selectable === false}>
                    {o.label}
                  </option>
                ))}
              </optgroup>
            ))}
            {!allValues.includes(model) && <option value="__custom">Своя: {model}</option>}
          </select>
          {geminiSelected && sysInfo.has_vertex_sa && (
            <div className="sp-desc">Работает через Vertex AI за счёт кредитов Google Cloud.</div>
          )}
          {geminiSelected && !sysInfo.has_vertex_sa && !sysInfo.has_gemini_key && (
            <Warn>
              Это модель Gemini. Добавьте ключ Gemini в разделе ключей API или войдите в Vertex через
              gcloud.
            </Warn>
          )}
          {imageModelSelected && (
            <Warn>
              Модели изображений создают только изображения, поэтому после сохранения для чата останется «Авто».
              Попросите JARVIS создать изображение — он сам использует эту модель.
            </Warn>
          )}
          {nativeAudio && (
            <div className="sp-desc">
              Модели с нативным аудио работают через Google Live API: двусторонний голос с перебиванием,
              без Whisper и TTS. Для текстовых сообщений используется текстовая модель Gemini. Нужен Vertex или
              ключ Gemini.
            </div>
          )}
          <details className="sp-more" open={!allValues.includes(model)}>
            <summary>Использовать ID модели</summary>
            <input
              type="text"
              className="sp-input sp-mono"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="точный ID модели"
              spellCheck={false}
            />
          </details>
          <More>
            В режиме «Авто» каждый запрос отправляется к самой слабой подходящей ранжированной модели
            среди провайдеров, для которых у вас есть ключ. Порядок указан в разделе «Маршрутизация».
            Запросы изображений обходят чат и сразу идут к специализированной модели Gemini.
          </More>
        </Field>
        <Toggle
          label="Использовать резервную модель, если текущая недоступна"
          checked={autoSwitch}
          onChange={setAutoSwitch}
          hint={
            autoSwitch
              ? "Если модель ограничена по частоте или недоступна, отвечает следующая в порядке маршрутизации, и это указано в ответе."
              : "Используется только эта модель. Несколько её ключей по-прежнему чередуются. Когда они исчерпаны, запрос завершается ошибкой с пояснением."
          }
        />
      </Group>
    </>
  );

  // Phone: the provider list is Auto plus every provider you have a key for, and
  // the model list is exactly what those keys reach (sysInfo.reachable_models). An
  // option's value carries its provider ("groq::llama-…"): the same id can be
  // served by two providers, and picking a model picks its provider too.
  const keyedProviders = ["gemini", "vertex", "groq", "openrouter", "nvidia", "mistral"].filter(
    (p) => (p === "vertex" ? sysInfo.has_vertex_sa : sysInfo[`has_${p}_key`]),
  );
  const reachable = (sysInfo.reachable_models || []).filter(
    (g) => providerMode === "auto" || g.provider === providerMode,
  );
  const modelValue = model === "auto" ? "auto" : `${providerMode}::${model}`;
  const modelListed = reachable.some((g) =>
    g.models.some((m) => `${g.provider}::${m}` === modelValue),
  );
  const providerName = PROVIDER_NAME[providerMode] || providerMode;
  const pickProvider = (next) => {
    setProviderMode(next);
    // A model the new provider can't serve would silently stop routing.
    const stays =
      next === "auto" ||
      (sysInfo.reachable_models || []).some((g) => g.provider === next && g.models.includes(model));
    if (!stays) setModel("auto");
  };
  const fallbackHint =
    model !== "auto"
      ? autoSwitch
        ? `If ${model} is rate-limited or down, another ${providerName} model answers first, then other providers. The reply says so.`
        : `Only ${model} is used. Several keys for it still rotate. When it runs out, the turn fails and says so.`
      : autoSwitch
        ? `If every ${providerName} model is rate-limited or down, another provider answers, and the reply says so.`
        : `Only ${providerName} models are used. When they're all out, the turn fails and says so.`;

  const mobileModelsPage = (
    <>
      <Group title="Провайдер">
        <Field
          hint={
            providerMode === "auto"
              ? "Каждый запрос отправляется к лучшей модели среди всех ваших ключей."
              : `Для чата и задач телефона используется ${providerName}. Ввод голосом не затрагивается.`
          }
        >
          <select
            className="sp-input"
            value={providerMode}
            onChange={(e) => pickProvider(e.target.value)}
            aria-label="Провайдер ИИ"
          >
            <option value="auto">Авто</option>
            {keyedProviders.map((p) => (
              <option key={p} value={p}>
                {PROVIDER_NAME[p]}
              </option>
            ))}
            {providerMode !== "auto" && !keyedProviders.includes(providerMode) && (
              <option value={providerMode}>{providerName} (нет ключа)</option>
            )}
          </select>
          {["openrouter", "nvidia", "mistral"].includes(providerMode) && (
            <Warn>
              Бесплатные модели {providerName} работают на общей мощности и часто заняты, поэтому
              ответы могут задерживаться или завершаться с ошибкой.
            </Warn>
          )}
        </Field>
      </Group>

      <Group title="Модель чата">
        <Field
          hint={
            model !== "auto"
              ? `Каждый запрос отправляется в ${model} через ${providerName}.`
              : providerMode === "auto"
                ? "JARVIS выбирает модель для каждого запроса: быструю для короткой беседы и более мощную для настоящей работы."
                : `JARVIS выбирает лучшую модель ${providerName} для каждого запроса.`
          }
        >
          <select
            className="sp-input"
            value={modelListed || model === "auto" ? modelValue : "__custom"}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "__custom") return;
              if (v === "auto") return setModel("auto");
              const [p, ...rest] = v.split("::");
              setProviderMode(p);
              setModel(rest.join("::"));
            }}
            aria-label="Модель чата"
          >
            <option value="auto">
              {providerMode === "auto" ? "Авто" : `Авто — лучшая модель ${providerName}`}
            </option>
            {reachable.map((g) => (
              <optgroup key={g.provider} label={PROVIDER_NAME[g.provider]}>
                {g.models.map((m) => (
                  <option key={m} value={`${g.provider}::${m}`}>
                    {m}
                  </option>
                ))}
              </optgroup>
            ))}
            {!modelListed && model !== "auto" && (
              <option value="__custom">{model} (недоступна)</option>
            )}
          </select>
          {reachable.length === 0 && (
            <div className="sp-desc">Модели появятся здесь после загрузки списков моделей ваших ключей.</div>
          )}
          {!modelListed && model !== "auto" && (
            <Warn>Ни один из ваших ключей больше не содержит модель {model} . Выберите другую модель или «Авто».</Warn>
          )}
        </Field>
        {!(providerMode === "auto" && model === "auto") && (
          <Toggle
            label="Использовать резервную модель при недоступности"
            checked={autoSwitch}
            onChange={setAutoSwitch}
            hint={fallbackHint}
          />
        )}
        <div className="sp-field">
          <More>
            «Авто» отправляет каждый запрос к самой слабой подходящей ранжированной модели; порядок
            указан в разделе «Маршрутизация». При ограничении частоты её заменяет следующая. Запросы
            изображений обходят чат и сразу идут к специализированной модели Gemini.
          </More>
        </div>
      </Group>
    </>
  );

  const modelsPage = IS_MOBILE ? mobileModelsPage : desktopModelsPage;

  const routingPage = (
    <>
      <RoutingSection routing={sysInfo.routing} onRerank={onRerankModels} />
      <QuotaPanel />
    </>
  );


  const multiKeyHint =
    "Ограничения бесплатного уровня считаются для каждого ключа. Вставьте несколько ключей, по одному в строке, и JARVIS будет чередовать их.";
  const keysPage = (
    <>
      <p className="sp-lede">
        {IS_MOBILE
          ? "Ключи остаются на этом устройстве. Сохранённый ключ больше никогда не показывается; вставьте новый, чтобы заменить его."
          : "Ключи хранятся в данных приложения, вне папки проекта. Сохранённый ключ больше никогда не показывается."}
      </p>
      {IS_MOBILE && <LocalBrainGroup />}
      {IS_MOBILE && providerMode === "vertex" ? (
        <Group title="Vertex AI">
          <KeyField
            label="JSON сервисного аккаунта"
            configured={sysInfo.has_vertex_sa}
            status={sysInfo.vertex_project ? `Проект ${sysInfo.vertex_project}` : undefined}
            note="Запускает чат Gemini за счёт кредитов Google Cloud."
            value={vertexSaJson}
            onChange={setVertexSaJson}
            placeholder="Вставьте весь JSON-файл"
            multiline
          />
          <KeyField
            label="Groq"
            configured={sysInfo.has_groq_key}
            note="Необязательно. Использует Whisper вместо Chirp для фразы «Hey Jarvis» и голосового ввода. Чат остаётся в Vertex."
            value={groqKey}
            onChange={setGroqKey}
            placeholder="gsk_…"
            removeName="groq_api_key"
            onSave={onSave}
          />
        </Group>
      ) : (
        <Group title="Чат и голос">
          <KeyField
            label="Groq"
            configured={sysInfo.has_groq_key}
            note="Голосовой ввод и чат."
            value={groqKey}
            onChange={setGroqKey}
            placeholder="gsk_…  по одному в строке"
            multiline
            removeName="groq_api_key"
            onSave={onSave}
          />
          <KeyField
            label={IS_MOBILE ? "Google" : "Gemini"}
            configured={sysInfo.has_gemini_key}
            value={geminiKey}
            onChange={setGeminiKey}
            placeholder={IS_MOBILE ? "AIza… or AQ.…  one per line" : "AIza…  one per line"}
            multiline
            removeName="gemini_api_key"
            onSave={onSave}
          />
          <div className="sp-field">
            <div className="sp-desc">{multiKeyHint}</div>
          </div>
        </Group>
      )}
      {IS_MOBILE && (
        <Group title="Дополнительные бесплатные провайдеры">
          {[
            ["OpenRouter", "openrouter", openrouterKey, setOpenrouterKey, "sk-or-…"],
            ["NVIDIA NIM", "nvidia", nvidiaKey, setNvidiaKey, "nvapi-…"],
            ["Mistral", "mistral", mistralKey, setMistralKey, "Ключ Mistral API"],
          ].map(([label, id, value, set, hint]) => (
            <KeyField
              key={id}
              label={label}
              configured={sysInfo[`has_${id}_key`]}
              value={value}
              onChange={set}
              placeholder={hint}
              removeName={`${id}_api_key`}
              onSave={onSave}
            />
          ))}
          <div className="sp-field">
            <div className="sp-desc">
              Больше бесплатной квоты. Их бесплатные модели находятся и ранжируются вместе с Gemini и Groq.
            </div>
            <Warn>
              В ответе резервной модели может учитываться всё, что отображается на экране во время задачи телефона.
              Бесплатный тариф Mistral обучается на отправленных ему данных.
            </Warn>
          </div>
        </Group>
      )}
      {IS_MOBILE && (
        <Group title="Резерв для веб-поиска">
          <KeyField
            label="Tavily"
            configured={sysInfo.has_tavily_key}
            note="Используется только когда поиск Gemini не может ответить — нет ключа или все ключи ограничены по частоте."
            value={tavilyKey}
            onChange={setTavilyKey}
            placeholder="tvly-…"
            removeName="tavily_api_key"
            onSave={onSave}
          />
          <KeyField
            label="Keenable"
            configured={sysInfo.has_keenable_key}
            note="Используется только когда поиск Gemini не может ответить, а при наличии ключа Tavily — после Tavily.
              Поисковые запросы записываются согласно стандартной политике Keenable; исключение — соглашение
              Enterprise с нулевым хранением данных."
            value={keenableKey}
            onChange={setKeenableKey}
            placeholder="Ключ Keenable API"
            removeName="keenable_api_key"
            onSave={onSave}
          />
        </Group>
      )}
      {!IS_MOBILE && (
        <Group title="Голос и места">
          <KeyField
            label="ElevenLabs"
            configured={sysInfo.has_elevenlabs_key}
            note="Премиальное преобразование текста в речь."
            value={elevenKey}
            onChange={setElevenKey}
            placeholder="Ключ ElevenLabs API"
          />
          <KeyField
            label="Google Maps"
            configured={sysInfo.has_google_maps_key || sysInfo.places_source === "google"}
            status={
              !sysInfo.has_google_maps_key && sysInfo.places_source === "google"
                ? "Через Vertex"
                : undefined
            }
            note={
              sysInfo.places_source === "google"
                ? "Точные места и расстояния поблизости. Активно."
                : "Точные места и расстояния поблизости вместо OpenStreetMap. В Vertex достаточно включить «Places API (New)» в вашем проекте."
            }
            value={mapsKey}
            onChange={setMapsKey}
            placeholder="AIza…"
          />
        </Group>
      )}
    </>
  );

  const voicePage = (
    <>
      <Group>
        {IS_MOBILE ? (
          <>
            <Toggle
              label="Ключевая фраза «Hey Jarvis»"
              checked={wakeWordOn}
              onChange={setWakeWordOn}
              hint="Распознавание выполняется на самом телефоне. Ничего не отправляется, пока не услышана ключевая фраза."
            />
            <Field label={`Чувствительность ключевой фразы: ${wakeSensitivity}`}>
              <input
                aria-label="Чувствительность ключевой фразы"
                type="range"
                min="0"
                max="100"
                step="5"
                value={wakeSensitivity}
                onChange={(event) => setWakeSensitivity(Number(event.target.value))}
                disabled={!wakeWordOn}
                style={{ width: "100%" }}
              />
              <p className="sp-desc">
                Более высокая чувствительность распознаёт тихую речь, но может чаще срабатывать. Более низкая строже.
                По умолчанию: 60. Применяется после сохранения изменений.
              </p>
            </Field>
            <Field label="Язык речи">
              <select
                className="sp-input"
                aria-label="Язык речи"
                value={speechLanguages}
                onChange={(e) => setSpeechLanguages(e.target.value)}
              >
                {SPEECH_LANGUAGE_OPTS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <p className="sp-desc">
                {SPEECH_LANGUAGE_OPTS.find((o) => o.value === speechLanguages)?.hint}
              </p>
            </Field>
            <Toggle
              label="Свободные руки с наушниками"
              checked={handsFreeOn}
              onChange={setHandsFreeOn}
              hint="В наушниках или гарнитуре перебивайте JARVIS голосом — он будет дольше слушать после каждого ответа. В машине ответы остаются короткими."
            />
            <VoicePicker value={ttsVoice} onChange={setTtsVoice} />
            <div className="sp-field">
              <More label="Разговор с любого экрана">
                Дважды проведите вниз от верхнего края экрана, нажмите на карандаш («Изменить») и перетащите
                плитку «Поговорить с Jarvis» в быстрые настройки. Одно нажатие откроет JARVIS поверх
                текущего приложения — он уже будет слушать. На заблокированном телефоне сначала потребуется разблокировка.
              </More>
            </div>
            <div className="sp-field">
              <More>
                Нужно разрешение на микрофон. Распознавание речи использует Cloud Speech-to-Text в Vertex
                или Groq Whisper в Groq и Gemini. Ответы озвучивает встроенная функция преобразования текста в речь.
              </More>
            </div>
          </>
        ) : (
          <Field label="Голос">
            <select className="sp-input" value={tts} onChange={(e) => setTts(e.target.value)}>
              {TTS_OPTS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {tts === "piper" && (
              <div className="sp-desc">
                Работает на устройстве без облачного API. Голосовая модель размером 60 МБ скачивается при первом ответе JARVIS.
              </div>
            )}
            {tts === "elevenlabs" &&
              (sysInfo.has_elevenlabs_key ? (
                <div className="sp-desc">
                  Самый естественный голос, но бесплатный тариф рассчитан примерно на 10 тыс. символов в месяц.
                </div>
              ) : (
                <Warn>Для ElevenLabs нужен ключ. Добавьте его в разделе ключей API.</Warn>
              ))}
          </Field>
        )}
        <div className="sp-field sp-row">
          <span className="sp-label">Ключевая фраза</span>
          <span className="sp-value">“Hey Jarvis”</span>
        </div>
      </Group>
      {IS_MOBILE && (
        <Group>
          <ActionRow
            icon="mic"
            title="Сделать JARVIS помощником телефона"
            desc="На открывшемся экране выберите JARVIS как приложение цифрового помощника. Жест помощника будет открывать JARVIS поверх текущего приложения, уже в режиме прослушивания."
            onClick={() => void androidPlatform.system.control("assistant")}
          />
        </Group>
      )}
      {gestureControls && (
        <Group>
          <ActionRow
            icon="camera"
            title="Открыть активности"
            desc="Читайте инструкции, выполняйте шаги и настраивайте жесты в рабочем пространстве «Активности»."
            onClick={() => (onOpenHandsFree ? onOpenHandsFree() : setPage("gestures"))}
          />
        </Group>
      )}
    </>
  );

  const automationPage = (
    <>
      <Group title="Автопилот">
        <Field
          label="Модель"
          hint={
            sysInfo.autopilot_model_active
              ? `Управляет многошаговыми задачами в браузере и на компьютере. Сейчас используется ${sysInfo.autopilot_model_active}.`
              : "Управляет многошаговыми задачами в браузере и на компьютере. Оставьте пустым для режима «Авто»."
          }
        >
          <input
            type="text"
            className="sp-input sp-mono"
            value={autopilotModel}
            onChange={(e) => setAutopilotModel(e.target.value)}
            placeholder="auto (авто), ID модели или ollama:llama3.1"
            spellCheck={false}
          />
        </Field>
        <Field
          label="Рассуждение на шагах"
          hint="«Динамический» глубже рассуждает на сложных шагах. «Выкл.» работает быстрее, но выбирает менее удачные действия на трудных страницах."
        >
          <select
            className="sp-input"
            value={autopilotThinking}
            onChange={(e) => setAutopilotThinking(e.target.value)}
          >
            <option value="dynamic">Динамический (рекомендуется)</option>
            <option value="off">Выкл.</option>
          </select>
        </Field>
        <Toggle
          label="Смотреть снимки экрана при затруднении"
          checked={autopilotVision}
          onChange={setAutopilotVision}
        />
      </Group>
      <Group title="Оповещения">
        <Toggle
          label="Сообщать о нагрузке системы"
          checked={sysAlerts}
          onChange={setSysAlerts}
          hint="Высокая загрузка ЦП, заполненная память или низкий заряд батареи. Напоминания календаря и таймеры не затрагиваются."
        />
      </Group>
      <Group title="Индикатор состояния">
        <Toggle
          label="Показывать поверх других приложений"
          checked={ovlEnabled}
          onChange={setOvlEnabled}
          hint="Небольшой индикатор над панелью задач показывает, слушает ли JARVIS или работает; рядом есть кнопка остановки."
        />
        {ovlEnabled && (
          <Field label="Скрывать в этих приложениях">
            <div className="dirlist">
              {ovlApps.length === 0 && (
                <StateMessage variant="empty" icon="info" title="Показывается в каждом приложении">
                  Добавьте имя процесса приложения, например chrome или code.
                </StateMessage>
              )}
              {ovlApps.map((a) => (
                <div key={a} className="dirlist-row">
                  <span className="dirlist-path" title={a}>
                    {a}
                  </span>
                  <button
                    className="dirlist-rm"
                    aria-label={`Снова показывать в ${a}`}
                    onClick={() => removeApp(a)}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
              ))}
            </div>
            <div className="sp-inline">
              <input
                type="text"
                className="sp-input sp-mono"
                value={newApp}
                placeholder="chrome"
                onChange={(e) => setNewApp(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addApp()}
              />
              <button type="button" className="sp-btn" onClick={addApp}>
                Скрыть
              </button>
            </div>
          </Field>
        )}
      </Group>
    </>
  );

  const locationPage = (
    <Group>
      <div className="sp-field sp-row">
        <span className="sp-label">Текущее</span>
        <span className="sp-value">
          {pinnedLoc?.label ? pinnedLoc.label.split(",")[0] : "Автоматически"}
        </span>
      </div>
      <Field
        label={pinnedLoc?.label ? "Закрепить другое место" : "Закрепить место"}
        hint={
          IS_MOBILE
            ? "Использует GPS, если разрешено, иначе — ваш IP. Закрепите свой район, если погода или расстояния определяются неверно."
            : "Использует GPS браузера или ваш IP. Закреплённое место имеет приоритет везде. Можно также сказать «установи моё местоположение на…»."
        }
      >
        <div className="sp-inline">
          <input
            type="text"
            className="sp-input"
            value={locInput}
            placeholder="Например, Лион, Франция"
            onChange={(e) => setLocInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && pinLocation()}
          />
          <button
            type="button"
            className="sp-btn"
            onClick={pinLocation}
            disabled={!locInput.trim()}
          >
            Закрепить
          </button>
        </div>
        {pinnedLoc?.label && (
          <button
            type="button"
            className="sp-link"
            onClick={() => onSetLocation && onSetLocation({ clear: true })}
          >
            Вернуться к автоматическому определению
          </button>
        )}
      </Field>
    </Group>
  );

  const linkedPage = (
    <Group title="Ваш ПК">
      {IS_MOBILE && onPair && (
        <ActionRow
          icon="monitor"
          title="Подключить ПК или настроить ТВ"
          desc="Сканируйте код ПК с Windows или найдите Android TV в этой сети Wi-Fi."
          onClick={onPair}
        />
      )}
      <Toggle
        label="Разрешить моему ПК поручать задачи этому телефону"
        checked={pcCommands}
        onChange={setPcCommands}
        hint="«Установи будильник на моём телефоне», сказанные на ПК или отправленные ему через WhatsApp (в том числе с разрешённого вами номера): будильники, таймеры, напоминания, фонарик, звонок, режим «Не беспокоить», громкость и музыка. JARVIS никогда не отправляет сообщения и не звонит, а также не читает телефон. Для ответа JARVIS должен быть открыт или недавно использован."
      />
      {IS_MOBILE && <PcToolsSettings pcTools={pcTools} pcState={pcState} />}
      {IS_MOBILE && deviceLink && <DeviceLinkSettings deviceLink={deviceLink} pcState={pcState} />}
    </Group>
  );

  // WhatsApp on this phone (WhatsAppInbox.kt): answers listed contacts through
  // WhatsApp's own notifications, e.g. while the PC is off.
  const whatsappGroup = (
    <Group title="WhatsApp на этом телефоне">
      <Field
        label="Отвечать в WhatsApp здесь"
        hint="Сообщения от указанных контактов, начинающиеся с «Jarvis», получают ответ через уведомление WhatsApp — ничего не открывается на экране. Если на ПК тоже подключён WhatsApp, режим «когда мой ПК не в сети» позволяет ПК отвечать, пока этот телефон подключён к нему."
      >
        <select className="sp-input" value={waMode} onChange={(e) => setWaMode(e.target.value)}>
          <option value="off">Выкл.</option>
          <option value="pc_off">Когда мой ПК не в сети</option>
          <option value="always">Всегда</option>
        </select>
      </Field>
      {waMode !== "off" && (
        <>
          <Field
            label="Кто может управлять JARVIS"
            hint="Имена контактов в точности как сохранены или номера через запятую. Группы и все остальные игнорируются."
          >
            <textarea
              className="sp-input"
              rows={2}
              value={waAllowed}
              placeholder="Рабочий номер, +91 98765 43210"
              onChange={(e) => setWaAllowed(e.target.value)}
              spellCheck={false}
            />
          </Field>
          {sysInfo.wa_access === false && (
            <div className="sp-field">
              <Warn>JARVIS нужен доступ к уведомлениям, чтобы видеть сообщения WhatsApp.</Warn>
              <button
                type="button"
                className="sp-btn"
                onClick={() => void requestNotificationAccess()}
              >
                Включить доступ к уведомлениям
              </button>
            </div>
          )}
          <div className="sp-field">
            <More label="Общение с JARVIS через собственный WhatsApp">
              WhatsApp не уведомляет вас о собственных сообщениях, поэтому чат «Написать себе» не может
              связаться с JARVIS на этом телефоне (связанный WhatsApp на ПК может). Чтобы общаться
              с ним здесь, выделите JARVIS отдельный номер — подойдёт WhatsApp Business со вторым
              номером на этом телефоне — и укажите свой основной номер выше. JARVIS отвечает, пока
              Android позволяет ему работать: после долгой работы в фоне вместо этого появляется
              уведомление «нажмите, чтобы запустить», а открытие JARVIS отвечает на него (или при
              включённой настройке «Отвечать при закрытом JARVIS» телефон сам отвечает на простые
              запросы). Он может ставить будильники, таймеры и напоминания, переключать функции
              телефона, включать музыку и искать информацию — но никогда не пишет другим и не читает телефон.
            </More>
          </div>
        </>
      )}
    </Group>
  );

  // Telegram on this phone (TelegramBot.kt): the user's own bot, read natively by
  // long-polling. Someone not allowed who writes is listed here to allow — that's how
  // the user's own account is paired without looking its id up.
  const telegramStatus =
    {
      ok: sysInfo.telegram_bot ? `Connected as @${sysInfo.telegram_bot}` : "Подключено",
      unauthorized: "Токен отклонён",
      conflict: "Используется в другом месте",
      offline: "Не удаётся подключиться к Telegram",
      no_token: "Не задано",
    }[sysInfo.telegram_state] || undefined;
  const telegramIds = telegramAllowed.split(/[^0-9]+/).filter(Boolean);
  const telegramAsked = (sysInfo.telegram_strangers || []).filter(
    (s) => !telegramIds.includes(String(s.id)),
  );
  const telegramGroup = IS_MOBILE && (
    <Group title="Telegram">
      <Toggle
        label="Отвечать через моего бота Telegram"
        checked={telegramOn}
        onChange={setTelegramOn}
        hint="Сообщения от указанных аккаунтов вашему боту Telegram получают ответ в том же чате. JARVIS может ставить будильники, таймеры и напоминания, переключать функции телефона, включать музыку и искать информацию — но никогда не пишет другим и не читает телефон."
      />
      {telegramOn && (
        <>
          <KeyField
            label="Токен бота"
            configured={sysInfo.has_telegram_token}
            status={telegramStatus}
            note="В Telegram напишите @BotFather, отправьте /newbot и вставьте выданный им токен. Он хранится в защищённом хранилище Android."
            value={telegramToken}
            onChange={setTelegramToken}
            placeholder="123456789:AA…"
            removeName="telegram_bot_token"
            onSave={onSave}
          />
          {sysInfo.telegram_state === "unauthorized" && (
            <Warn>Telegram отклонил этот токен. Получите новый у @BotFather (/token).</Warn>
          )}
          {sysInfo.telegram_state === "conflict" && (
            <Warn>
              Другая программа читает сообщения этого бота. Остановите её или создайте для JARVIS
              отдельного бота.
            </Warn>
          )}
          <Field
            label="Кто может управлять JARVIS"
            hint="Идентификаторы пользователей Telegram через запятую. Напишите своему боту со своего аккаунта — пользователь появится ниже для разрешения. Группы и все остальные игнорируются."
          >
            <textarea
              className="sp-input"
              rows={2}
              value={telegramAllowed}
              placeholder="123456789"
              onChange={(e) => setTelegramAllowed(e.target.value)}
              spellCheck={false}
            />
          </Field>
          {telegramAsked.length > 0 && (
            <div className="sp-field">
              <div className="sp-label">Запросили доступ к JARVIS</div>
              {telegramAsked.map((s) => (
                <div key={s.id} className="sp-asked">
                  <span>
                    {s.name} <span className="sp-desc">· id {s.id}</span>
                  </span>
                  <button
                    type="button"
                    className="sp-btn"
                    onClick={() => setTelegramAllowed([...telegramIds, String(s.id)].join(", "))}
                  >
                    Разрешить
                  </button>
                </div>
              ))}
              <div className="sp-desc">Разрешайте только знакомым аккаунтам, затем сохраните изменения.</div>
            </div>
          )}
          <div className="sp-field">
            <More label="Как работает бот Telegram">
              JARVIS читает сообщения бота с этого телефона через защищённое соединение, которое Telegram
              поддерживает открытым — наши серверы не участвуют. Он отвечает, пока Android позволяет ему
              работать: после долгой работы в фоне вместо этого появляется уведомление «нажмите, чтобы
              запустить», а открытие JARVIS отвечает на него. При включённой ключевой фразе JARVIS
              работает постоянно и сразу замечает сообщения; иначе проверяет их не реже чем раз в 15 минут.
              Сообщения старше 15 минут при обнаружении JARVIS не выполняются, и отправитель получает уведомление.
            </More>
          </div>
        </>
      )}
    </Group>
  );

  // Answering with JARVIS closed (BackgroundTurn.kt, MASTERPLAN idea 1): the phone plans
  // simple requests itself, through the Rust core's strict planner. Off by default.
  const closedGroup = IS_MOBILE && (waMode !== "off" || telegramOn) && (
    <Group title="Когда JARVIS закрыт">
      <Toggle
        label="Отвечать при закрытом JARVIS"
        checked={bgAnswer}
        onChange={setBgAnswer}
        hint="Когда Android приостановил JARVIS, телефон сам отвечает на запросы WhatsApp и Telegram, не дожидаясь открытия JARVIS. Он может только переключать функции телефона, менять громкость, ставить таймер, будильник или напоминание, а также сообщать время, дату и погоду; всё остальное по-прежнему требует вашего участия. Используются те же ключи моделей, что и для чата. Применяется после сохранения изменений."
      />
    </Group>
  );

  const calendarPage = (
    <Group>
      <Toggle
        label="Добавлять записи в календарь телефона"
        checked={calendarSync}
        onChange={(on) => {
          setCalendarSync(on);
          // Ask here, not mid-action: at the moment JARVIS is adding an
          // event it is also launching the calendar, and the permission
          // dialog would lose that race.
          if (on) void requestCalendarPermission();
        }}
        hint="Записи появятся в Google Календаре и на других ваших устройствах. Выключите настройку, чтобы хранить расписание только в JARVIS."
      />
      {IS_MOBILE && <AlarmClashSetting />}
      <div className="sp-field">
        <More label="Если вы отклоните доступ к календарю">
          JARVIS откроет собственный экран создания события в календаре — вы сможете добавить его
          вручную.
        </More>
      </div>
    </Group>
  );

  const filesPage = IS_MOBILE ? (
    <Group>
      <div className="sp-field sp-row">
        <span className="sp-label">Папка</span>
        <span className="sp-value sp-mono">{grantedFolder ? grantedFolder.name : "Нет"}</span>
      </div>
      <Field hint="JARVIS может просматривать эту папку и читать находящиеся в ней текстовые файлы. Он никогда не сможет записывать, перемещать или удалять что-либо.">
        <button type="button" className="sp-btn" onClick={chooseFolder}>
          {grantedFolder ? "Изменить папку" : "Выбрать папку"}
        </button>
      </Field>
    </Group>
  ) : (
    <>
      <Group title="Куда JARVIS сохраняет файлы">
        <Field hint="Изображения, записи и документы сохраняются здесь во вложенных папках.">
          <input
            type="text"
            className="sp-input sp-mono"
            value={storageDir}
            onChange={(e) => setStorageDir(e.target.value)}
            placeholder="C:\Users\you\Jarvis"
            spellCheck={false}
          />
        </Field>
      </Group>
      <Group title="Папки, которые JARVIS может читать">
        <Field hint="JARVIS может просматривать эти папки и читать файлы внутри, каждый раз спрашивая разрешение. Он никогда не сможет запускать, записывать, перемещать или удалять что-либо.">
          <div className="dirlist">
            {dirs.length === 0 && (
              <StateMessage variant="empty" icon="folder" title="Папок пока нет">
                Добавьте папку, чтобы JARVIS мог читать файлы из неё.
              </StateMessage>
            )}
            {dirs.map((d) => (
              <div key={d} className="dirlist-row">
                <span className="dirlist-path" title={d}>
                  {d}
                </span>
                <button
                  className="dirlist-rm"
                  aria-label={`Удалить ${d}`}
                  onClick={() => removeDir(d)}
                >
                  <Icon name="close" size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="sp-inline">
            <input
              type="text"
              className="sp-input sp-mono"
              value={newDir}
              placeholder="C:\Users\you\Documents"
              onChange={(e) => setNewDir(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addDir()}
              spellCheck={false}
            />
            <button type="button" className="sp-btn" onClick={addDir}>
              Добавить
            </button>
          </div>
        </Field>
      </Group>
    </>
  );

  const skillsPage = (
    <>
      <Group title="Импортировать навык">
        <Field label="Выберите файл навыка">
          <input
            aria-label="Выберите файл навыка"
            className="sp-input"
            type="file"
            accept=".md,.markdown,.txt,.json,text/markdown,text/plain,application/json"
            onChange={importSkill}
            disabled={importingSkill}
          />
          <p className="sp-desc">
            Импортируйте инструкции на английском языке из Markdown, текста или JSON. Навыки сразу сохраняются
            на этом устройстве. Проверьте каждый импорт перед включением.
          </p>
          <p className="sp-desc">
            Необязательные ключевые слова ограничивают навык подходящими запросами. Без ключевых слов включённый
            навык даёт общие рекомендации. Для одного запроса используется не более трёх подходящих навыков.
          </p>
          <a
            className="sp-link"
            href={
              "data:text/markdown;charset=utf-8," +
              encodeURIComponent(
                "---\nname: Research Helper\ndescription: Compare reliable sources\nkeywords: research, sources\n---\nPrefer primary sources. State uncertainty and cite your sources.",
              )
            }
            download="jarvis-skill-template.md"
          >
            Скачать пример навыка
          </a>
          {skillMessage && (
            <p className="sp-desc" role="status" aria-live="polite">
              {skillMessage}
            </p>
          )}
        </Field>
      </Group>
      <Group title={`Ваши навыки (${skills.length})`}>
        {!skills.length ? (
          <StateMessage icon="spark" title="Пользовательских навыков пока нет">
            Импортируйте навык для повторного использования стиля письма, метода исследования или чек-листа.
          </StateMessage>
        ) : (
          skills.map((skill) => (
            <div className="skill-entry" key={skill.id}>
              <div className="skill-entry-info">
                <div className="sp-label">{skill.name}</div>
                <div className="sp-desc">{skill.description || skill.sourceName}</div>
                <div className="sp-desc">
                  {skill.keywords.length
                    ? `Ключевые слова: ${skill.keywords.join(", ")}`
                    : "Общие рекомендации"}
                </div>
                <details>
                  <summary>Проверить инструкции</summary>
                  <pre>{skill.content}</pre>
                </details>
                <label className="sp-check">
                  <input
                    type="checkbox"
                    checked={skill.enabled}
                    onChange={(event) =>
                      changeSkills(
                        skills.map((item) =>
                          item.id === skill.id ? { ...item, enabled: event.target.checked } : item,
                        ),
                      )
                    }
                  />
                  Использовать этот навык
                </label>
              </div>
              <button
                type="button"
                className="dirlist-rm"
                aria-label={`Удалить навык ${skill.name}`}
                onClick={() => changeSkills(skills.filter((item) => item.id !== skill.id))}
              >
                <Icon name="close" size={14} />
              </button>
            </div>
          ))
        )}
      </Group>
      <Group title="О навыках">
        <p className="sp-desc">
          Навыки направляют ответы, но не добавляют инструменты или разрешения. Импортированные скрипты
          никогда не выполняются. Локально хранится до 50 навыков, по 12 000 символов инструкций на каждый.
        </p>
      </Group>
    </>
  );

  const diagnosticsPage = (
    <>
      {IS_MOBILE && (
        <Group title="Бета-версия экосистемы">
          <Toggle
            label="Предварительная версия Foundation"
            checked={sysInfo.ecosystem_beta === true}
            onChange={(value) => void onSave({ ecosystem_beta: value })}
            hint="Включает карточки задач беседы, состояние экосистемы и приватную диагностику. Подтверждение устройства ожидается; последующие этапы пока недоступны."
          />
        </Group>
      )}
      {IS_MOBILE && (
        <Group title="Обновления">
          {updater && <UpdateSettings updater={updater} onCloseSettings={onClose} />}
          <Toggle
            label="Включать бета-обновления"
            checked={sysInfo.update_channel === "beta"}
            onChange={(value) => void onSave({ update_channel: value ? "beta" : "stable" })}
            hint="По умолчанию используется стабильный канал. Бета также проверяет предварительные версии; устанавливать их или нет — ваш выбор. Существующие установщики и данные приложения сохраняются."
          />
        </Group>
      )}
      {IS_MOBILE && sysInfo.ecosystem_beta === true && (
        <EcosystemHealth
          sysInfo={sysInfo}
          pcState={pcState || "idle"}
          pcVersion={pcVersion}
          tasks={tasks}
          onNavigate={setPage}
          onPair={onPair}
          onTest={onRepairSetup}
        />
      )}
      <Group title="Сейчас">
        <div className="sp-field sp-row">
          <span className="sp-label">Провайдер</span>
          <span className="sp-value">
            {PROVIDER_NAME[sysInfo.provider_mode || sysInfo.provider] ||
              sysInfo.provider_mode ||
              sysInfo.provider}
          </span>
        </div>
        {sysInfo.ram != null && (
          <div className="sp-field sp-row">
            <span className="sp-label">Доступная память</span>
            <span className="sp-value sp-mono">{sysInfo.ram} GB</span>
          </div>
        )}
      </Group>
      <Group title={IS_MOBILE ? "Подключение" : "Компоненты"}>
        <Field
          hint={
            IS_MOBILE
              ? "Проверяет сеть и доступность Groq и Gemini по вашим ключам."
              : "Повторно скачивает браузерный движок, модель речи или голос, если функции требуется настройка. Прогресс отображается на главном экране."
          }
        >
          <button
            type="button"
            className="sp-btn"
            onClick={() => {
              if (onRepairSetup) onRepairSetup();
              onClose();
            }}
            disabled={!onRepairSetup}
          >
            {IS_MOBILE ? "Запустить проверку подключения" : "Восстановить компоненты"}
          </button>
        </Field>
      </Group>
      {IS_MOBILE && (
        <SelfTestGroup onRun={onSelfTest} sysInfo={sysInfo} pcState={pcState} onPhone />
      )}
      {IS_MOBILE && <IntentLogGroup />}
    </>
  );

  /* ── Index: every page with its live readout ── */

  const keyFlags = IS_MOBILE
    ? [
        "vertex_sa",
        "groq_key",
        "gemini_key",
        "openrouter_key",
        "nvidia_key",
        "mistral_key",
        "tavily_key",
        "keenable_key",
      ]
    : ["groq_key", "gemini_key", "elevenlabs_key", "google_maps_key"];
  const keyCount = keyFlags.filter((k) => sysInfo[`has_${k}`]).length;
  const rankedCount = sysInfo.routing?.models?.length ?? 0;
  const restingCount = quota.snapshot().benched?.length ?? 0;

  // tone: "on" = configured/active, "off" = inactive, "warn" = needs attention.
  // Every page; the nav groups them below.
  const pages = [
    [
      {
        id: "models",
        title: "Интеллект",
        icon: "spark",
        desc: "Где JARVIS думает и какую модель использует.",
        words: "model provider llm vertex gemini groq auto level",
        value: model !== "auto" ? model : PROVIDER_NAME[providerMode] || providerMode,
        tone: "on",
        body: modelsPage,
      },
      IS_MOBILE && {
        id: "skills",
        title: "Навыки",
        icon: "spark",
        desc: "Импортируйте, проверяйте и включайте повторно используемые инструкции.",
        words: "skills import upload markdown json instructions",
        value: `${skills.filter((skill) => skill.enabled).length} включено`,
        tone: skills.some((skill) => skill.enabled) ? "on" : "off",
        body: skillsPage,
      },
      {
        id: "routing",
        title: "Маршрутизация и квота",
        icon: "route",
        desc: "Как запросы распределяются между вашими моделями и ключами.",
        words: "rate limit benched rank quota",
        value: restingCount
          ? `${restingCount} ожидают`
          : rankedCount
            ? `${rankedCount} ranked`
            : "Не ранжировано",
        tone: restingCount ? "warn" : rankedCount ? "on" : "off",
        body: routingPage,
      },
      {
        id: "keys",
        title: "Ключи API",
        icon: "key",
        desc: IS_MOBILE
          ? "Учётные данные провайдеров моделей. Зашифрованы на этом телефоне."
          : "Учётные данные провайдеров моделей и сервисов.",
        words: "groq gemini openrouter nvidia mistral tavily keenable credentials",
        value: keyCount ? `Подключено: ${keyCount}` : "Нет",
        tone: keyCount ? "on" : "warn",
        body: keysPage,
      },
    ],
    [
      {
        id: "voice",
        title: "Голос",
        icon: "volume",
        desc: "Как JARVIS звучит, просыпается и говорит без вашего запроса.",
        words:
          "wake word speech tts hey jarvis mic microphone assistant gesture digital assistant earbuds headphones headset bluetooth hands-free car driving",
        value: IS_MOBILE
          ? wakeWordOn
            ? "Ключевая фраза включена"
            : "Ключевая фраза выключена"
          : TTS_OPTS.find((o) => o.value === tts)?.short || tts,
        tone: (IS_MOBILE ? wakeWordOn : tts !== "off") ? "on" : "off",
        body: voicePage,
      },
      gestureControls && {
        id: "gestures",
        title: "Активности и жесты",
        icon: "camera",
        desc: "Управляйте JARVIS жестами. Попробуйте позу, потренируйтесь и выберите действие.",
        words:
          "hand gesture camera practice motion hands free recognition poses read reading steps activities",
        value: gestureControls.status.running ? "Камера включена" : "Камера выключена",
        tone: gestureControls.status.running ? "on" : "off",
        body: <GestureControls controls={gestureControls} onOpen={onOpenHandsFree} />,
      },
      // One tap through everything the phone's setup depends on (brain/setupCheck.ts).
      IS_MOBILE && {
        id: "doctor",
        title: "Проверить настройку",
        icon: "check",
        desc: "Найдите, что мешает JARVIS работать, и исправьте это.",
        words: "doctor check setup problems fix permissions troubleshoot not working broken",
        value: "",
        tone: null,
        body: (
          <SetupCheck
            sysInfo={sysInfo}
            pcState={pcState || "idle"}
            onNavigate={setPage}
            onPair={onPair}
            onTest={onRepairSetup}
          />
        ),
      },
      // The phone's brain reads it; the desktop's Python brain has its own memory.
      IS_MOBILE && {
        id: "about",
        title: "О вас",
        icon: "user",
        desc: "Что JARVIS знает о вас и каким характером обладает.",
        words: "about me profile personality soul tone name preferences character",
        value: "",
        tone: null,
        body: <AboutYou />,
      },
      onOpenCustomize && {
        id: "interface",
        title: "Интерфейс",
        icon: "layout",
        desc: "Внешний вид и компоновка главного экрана.",
        words: "home screen customize theme iron man look cards top bar toolbar header buttons",
        value: "",
        tone: null,
        body: (
          <Group title="Главный экран">
            <ActionRow
              icon="palette"
              title="Настроить главный экран"
              desc="Тема, цвета, режим Modern или Iron Man, фон и отображаемые карточки."
              onClick={onOpenCustomize}
            />
            {IS_MOBILE && (
              <ActionRow
                icon="layout"
                title="Изменить верхнюю панель"
                desc="Выберите кнопки, их порядок, состояние и подписи."
                onClick={onOpenCustomize}
              />
            )}
          </Group>
        ),
      },
      !IS_MOBILE && {
        id: "automation",
        title: "Автопилот",
        icon: "cursor",
        desc: "Оператор, который управляет браузером и компьютером для выполнения многошаговых задач.",
        words: "operator browser desktop agent",
        value: autopilotModel.trim() || "Авто",
        tone: "on",
        body: automationPage,
      },
      {
        id: "location",
        title: "Местоположение",
        icon: "pin",
        desc: "Где вы находитесь — для погоды и мест поблизости.",
        words: "city gps pin weather",
        value: pinnedLoc?.label ? pinnedLoc.label.split(",")[0] : "Автоматически",
        tone: "on",
        body: locationPage,
      },
      {
        id: "calendar",
        title: "Календарь",
        icon: "calendar",
        desc: "Ваше расписание и его синхронизация с календарём телефона.",
        words: "agenda events sync",
        value: calendarSync ? "Синхронизируется" : "Только в приложении",
        tone: calendarSync ? "on" : "off",
        body: calendarPage,
      },
      IS_MOBILE && {
        id: "linked",
        title: "Устройства",
        icon: "phone",
        desc: "Ваш ПК, телевизор, WhatsApp, Telegram и пропущенные уведомления.",
        words:
          "pc windows whatsapp telegram bot paired remote tv television pair missed notifications log mcp server servers",
        value:
          waMode !== "off" && telegramOn
            ? "WhatsApp, Telegram"
            : waMode !== "off"
              ? "WhatsApp включён"
              : telegramOn
                ? "Telegram включён"
                : pcCommands
                  ? "ПК может отправлять запросы"
                  : "Выкл.",
        tone: pcCommands || waMode !== "off" || telegramOn ? "on" : "off",
        body: (
          <>
            {linkedPage}
            <McpSettings mcp={mcp} />
            {whatsappGroup}
            {telegramGroup}
            {closedGroup}
            <EventLogSettings />
          </>
        ),
      },
      {
        id: "files",
        title: "Файлы",
        icon: "folder",
        desc: "Где JARVIS хранит файлы и что ему разрешено читать.",
        words: "storage folder documents",
        value: IS_MOBILE
          ? grantedFolder?.name || "Нет папки"
          : `${dirs.length} пап${dirs.length === 1 ? "ка" : "ки"}`,
        tone: (IS_MOBILE ? grantedFolder : dirs.length) ? "on" : "off",
        body: filesPage,
      },
    ],
    [
      {
        id: "diagnostics",
        title: "Состояние экосистемы",
        icon: "wrench",
        desc: "Подключения, разрешения, готовность и приватная диагностика.",
        words:
          "health diagnostics permissions background compatibility version debug self-test self test intent log update updates beta logs export report",
        value: "",
        tone: null,
        body: diagnosticsPage,
      },
    ],
  ]
    .flat()
    .filter(Boolean);
  // The desktop's Settings groups, in its order; the phone's are MOBILE_SECTIONS.
  const byId = Object.fromEntries(pages.map((pg) => [pg.id, pg]));
  const sections = (
    IS_MOBILE
      ? MOBILE_SECTIONS
      : [
          ["Интеллект", ["models", "keys", "routing", "automation", "skills"]],
          ["Возможности", ["voice", "gestures", "interface", "files", "location", "calendar"]],
          ["Подключения", ["linked"]],
          ["Система", ["diagnostics"]],
        ]
  )
    .map(([label, ids]) => ({ label, items: ids.map((id) => byId[id]).filter(Boolean) }))
    .filter((g) => g.items.length);

  const current = pages.find((p) => p.id === page);
  const q = query.trim().toLowerCase();
  const shownSections = q
    ? sections
        .map((g) => ({
          ...g,
          items: g.items.filter((p) => `${p.title} ${p.desc} ${p.words}`.toLowerCase().includes(q)),
        }))
        .filter((g) => g.items.length)
    : sections;
  const drilled = !wide && current;

  return (
    <div className="settings-overlay" onClick={requestClose}>
      <div
        className={`sp ${wide ? "sp--wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Настройки"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sp-hdr">
          {drilled ? (
            <button type="button" className="sp-back" onClick={() => setPage(null)}>
              <Icon name="chevronLeft" size={18} />
              <span>Настройки</span>
            </button>
          ) : (
            <h2 className="sp-title">Настройки</h2>
          )}
          <button
            type="button"
            className="sp-close"
            onClick={requestClose}
            aria-label="Закрыть настройки"
          >
            <Icon name="close" size={18} />
          </button>
        </header>

        {/* On the phone each page starts at the top, not at the index's scroll. */}
        <div className="sp-body" key={wide ? "wide" : page || "index"}>
          {(wide || !current) && (
            <nav className="sp-nav" aria-label="Разделы настроек">
              <label className="sp-search sp-nav-search">
                <Icon name="search" size={16} />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Поиск по настройкам…"
                  aria-label="Поиск по настройкам"
                />
              </label>
              {shownSections.length === 0 && (
                <p className="sp-none">Нет настроек, соответствующих запросу «{query}».</p>
              )}
              {shownSections.map((group) => {
                // Search shows matching Advanced pages without the fold.
                const fold = IS_MOBILE && group.label === "Дополнительно" && !q;
                return (
                  <div className="sp-nav-block" key={group.label || "main"}>
                    {group.label && !fold && <div className="sp-nav-label">{group.label}</div>}
                    <div className="sp-nav-group">
                      {fold && (
                        <button
                          type="button"
                          className="sp-nav-row"
                          aria-expanded={advancedOpen}
                          onClick={() => setAdvancedOpen((open) => !open)}
                        >
                          <Icon name="settings" size={18} className="sp-nav-ico" />
                          <span className="sp-nav-title">Дополнительно</span>
                          <Icon
                            name={advancedOpen ? "chevronUp" : "chevronDown"}
                            size={16}
                            className="sp-nav-chev"
                          />
                        </button>
                      )}
                      {(!fold || advancedOpen) &&
                        group.items.map((p) => (
                          <button
                            type="button"
                            key={p.id}
                            className={`sp-nav-row ${p.id === page ? "is-current" : ""}`}
                            aria-current={p.id === page ? "page" : undefined}
                            onClick={() =>
                              p.id === "gestures" && onOpenHandsFree
                                ? onOpenHandsFree()
                                : setPage(p.id)
                            }
                          >
                            <Icon name={p.icon} size={18} className="sp-nav-ico" />
                            <span className="sp-nav-title">{p.title}</span>
                            {p.value && (
                              <span
                                className={`sp-readout ${p.tone ? `sp-readout--${p.tone}` : ""}`}
                              >
                                {p.value}
                              </span>
                            )}
                            {!wide && (
                              <Icon name="chevronRight" size={16} className="sp-nav-chev" />
                            )}
                          </button>
                        ))}
                    </div>
                  </div>
                );
              })}
            </nav>
          )}
          {current && (
            <div className="sp-page" key={current.id}>
              {current.id !== "gestures" && <h2 className="sp-page-title">{current.title}</h2>}
              {current.id !== "gestures" && current.desc && (
                <p className="sp-page-desc">{current.desc}</p>
              )}
              {current.body}
            </div>
          )}
        </div>

        <footer className="sp-foot">
          <span className="sp-foot-note" aria-live="polite">
            {saveError ||
              (closeArmed && dirty
                ? "Несохранённые изменения — закройте ещё раз, чтобы отменить их, или сохраните"
                : dirty
                  ? "Несохранённые изменения"
                  : "")}
          </span>
          <button
            type="button"
            className={`sp-btn ${dirty ? "sp-btn--primary" : ""}`}
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? "Сохранение…" : "Сохранить изменения"}
          </button>
        </footer>
      </div>
    </div>
  );
}
