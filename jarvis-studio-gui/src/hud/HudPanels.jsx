/* HudPanels.jsx — the menus that open over the home screen: Skills, Capabilities,
   Device (the desktop's Power), Memory and the chat, plus the agent row. The home
   screen's own cards are widgets.jsx. Each menu is a Sheet: full screen on a phone. */

import { useState, useEffect, useRef, useCallback, memo } from "react";
import { IS_MOBILE } from "../hooks/useAssistant";
import ResponseRenderer from "../components/ResponseRenderer";
import ChatToolActivity from "../components/ChatToolActivity";
import Icon from "../components/Icon";
import StateMessage from "../components/StateMessage";
import Sheet, { ActionRow, Field, Group, HeaderButton, Toggle } from "../components/Sheet";
import { useAndroidBack } from "../hooks/useAndroidBack";
import { digestEnabled, setDigestEnabled } from "../brain/memory/digest";
import { agentById, agentsFor } from "../brain/agents";
import { RoutinesWidget, StandingRemindersWidget } from "./widgets";
import MissionsWidget from "./MissionsWidget";
import LaterRemindersWidget from "./LaterRemindersWidget";
import { LearnFromTasks } from "./LearnFromTasks";
import { PlaybookDetails, RecordDemonstration } from "./TeachByShowing";

/* ───────── Skills — quick tools, with their results shown in place ───────── */
export function SkillsOverlay({
  onOpenHandsFree,
  open,
  onClose,
  recordings = {},
  runAction,
  allowedDirs = [],
  onSaveDirs,
}) {
  const [qrText, setQrText] = useState("");
  const [qr, setQr] = useState(null); // {imageUrl, text}
  const [clip, setClip] = useState(null); // ToolResult
  const [dirPath, setDirPath] = useState("");
  const [newDir, setNewDir] = useState("");

  // The phone's runAction resolves to the tool's result; the desktop's is
  // fire-and-forget (the backend shows the outcome itself), so close there.
  const run = async (spec) => {
    const r = await runAction(spec);
    if (r === undefined) onClose();
    return r;
  };
  const makeQr = async () => {
    const t = qrText.trim();
    if (!t) return;
    const r = await run({ type: "qr_code", text: t });
    if (r?.ok && r.data?.imageUrl) setQr({ imageUrl: r.data.imageUrl, text: t });
  };
  const listDir = () => dirPath.trim() && run({ type: "list_dir", path: dirPath.trim() });
  const addDir = () => {
    const d = newDir.trim().replace(/^["']|["']$/g, "");
    if (d && !allowedDirs.includes(d)) onSaveDirs([...allowedDirs, d]);
    setNewDir("");
  };

  return (
    <Sheet
      open={open}
      title="Навыки"
      sub="Быстрые инструменты, которые JARVIS может запустить прямо сейчас"
      onClose={onClose}
    >
      <div className="sp-sheet">
        <Group title="Действия">
          <ActionRow
            icon="skills"
            title="Читать текст"
            desc="Читайте и сохраняйте закладки без ключа AI."
            onClick={() => {
              onClose();
              onOpenHandsFree?.("reading");
            }}
          />
          <ActionRow
            icon="skills"
            title="Следовать шагам"
            desc="Не теряйте место в рецепте или инструкции."
            onClick={() => {
              onClose();
              onOpenHandsFree?.("cooking");
            }}
          />
          <ActionRow
            icon="hand"
            title="Все действия и жесты"
            desc="Музыка, настройка, практика и собственные позы."
            onClick={() => {
              onClose();
              onOpenHandsFree?.();
            }}
          />
        </Group>
        <Group title="QR-код">
          <Field hint="Любой, кто отсканирует код, получит эту ссылку или текст.">
            <div className="sp-inline">
              <input
                className="sp-input"
                value={qrText}
                placeholder="Ссылка или текст"
                onChange={(e) => setQrText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && makeQr()}
                aria-label="Содержимое QR-кода"
              />
              <button type="button" className="sp-btn" onClick={makeQr} disabled={!qrText.trim()}>
                Создать
              </button>
            </div>
          </Field>
          {qr && (
            <div className="sp-field skill-qr">
              <img src={qr.imageUrl} alt={`QR-код: ${qr.text}`} width="200" height="200" />
              <span className="sp-desc">{qr.text}</span>
            </div>
          )}
        </Group>

        {IS_MOBILE && (
          <Group title="Буфер обмена">
            <ActionRow
              icon="clipboard"
              title="Читать буфер обмена"
              desc="Показывает последний скопированный элемент."
              onClick={async () => setClip(await run({ type: "clipboard" }))}
            />
            {clip && (
              <div className="sp-field">
                <span className={`sp-desc ${clip.ok === false ? "skill-err" : "skill-out"}`}>
                  {clip.summary}
                </span>
              </div>
            )}
          </Group>
        )}

        {!IS_MOBILE && (
          <>
            <Group title="Запись">
              {[
                ["audio", "Микрофон"],
                ["video", "Веб-камера"],
                ["screen", "Экран"],
              ].map(([media, label]) => (
                <Toggle
                  key={media}
                  label={label}
                  checked={Boolean(recordings[media])}
                  onChange={(on) => runAction({ type: "record", media, do: on ? "start" : "stop" })}
                />
              ))}
              <div className="sp-field">
                <span className="sp-desc">
                  Запись продолжается, пока вы её не остановите. Файл сохраняется в папку JARVIS.
                </span>
              </div>
            </Group>
            <Group title="Быстрые инструменты">
              <ActionRow
                icon="camera"
                title="Сделать снимок экрана"
                onClick={() => run({ type: "screenshot" })}
              />
              <Field label="Показать содержимое разрешённой папки">
                <div className="sp-inline">
                  <input
                    className="sp-input sp-mono"
                    value={dirPath}
                    placeholder="C:\Users\you\Documents"
                    onChange={(e) => setDirPath(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && listDir()}
                  />
                  <button
                    type="button"
                    className="sp-btn"
                    disabled={!dirPath.trim()}
                    onClick={listDir}
                  >
                    Показать
                  </button>
                </div>
              </Field>
            </Group>
            <Group title="Папки, которые может читать JARVIS">
              <Field hint="JARVIS может показывать их содержимое и читать файлы внутри, каждый раз спрашивая вас. Он никогда не сможет запускать, записывать, перемещать или удалять что-либо.">
                <div className="dirlist">
                  {allowedDirs.length === 0 && (
                    <StateMessage variant="empty" icon="folder" title="Папок пока нет">
                      Добавьте папку, чтобы JARVIS мог читать из неё файлы.
                    </StateMessage>
                  )}
                  {allowedDirs.map((d) => (
                    <div key={d} className="dirlist-row">
                      <span className="dirlist-path" title={d}>
                        {d}
                      </span>
                      <button
                        className="dirlist-rm"
                        aria-label={`Удалить ${d}`}
                        onClick={() => onSaveDirs(allowedDirs.filter((x) => x !== d))}
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="sp-inline">
                  <input
                    className="sp-input sp-mono"
                    value={newDir}
                    placeholder="C:\Users\you\Documents"
                    onChange={(e) => setNewDir(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addDir()}
                  />
                  <button type="button" className="sp-btn" onClick={addDir}>
                    Добавить
                  </button>
                </div>
              </Field>
            </Group>
          </>
        )}
      </div>
    </Sheet>
  );
}

/* ───────── Capabilities — what to ask, with examples that fill the chat box ───────── */
// `say` is an example request. Tapping it puts it in the chat box to edit or send,
// never sends straight away: "Remind me at 6 pm" would really set a reminder.
const MOBILE_CAPABILITIES = [
  {
    group: "Разговор и память",
    items: [
      { t: "Отвечать на вопросы и объяснять", say: "Explain how a heat pump works" },
      { t: "Запоминать то, что вы рассказываете", say: "What do you remember about me?" },
      {
        t: "Просматривать отправленные фотографии",
        note: "Нажмите на скрепку в чате. Требуется ключ Gemini или Vertex AI.",
      },
      {
        t: "Короткие разговорные ответы",
        note: "Включите режим разговора кнопкой с облачком в верхней части чата.",
      },
    ],
  },
  {
    group: "На этом телефоне",
    items: [
      { t: "Открывать приложения и сайты", say: "Open YouTube" },
      {
        t: "Выполнять задачи в других приложениях",
        say: "Open Spotify and play lofi beats",
        note: "Требуется управление приложениями: включите его на карточке «Требуется ваше действие» на главном экране.",
      },
      { t: "Настраивать громкость медиа или отключать звук", say: "Set the volume to 30%" },
      { t: "Читать буфер обмена", say: "What's on my clipboard?" },
    ],
  },
  {
    group: "Внешний мир",
    items: [
      { t: "Погода и прогнозы", say: "Will it rain tomorrow?" },
      { t: "Заголовки новостей", say: "What's in the tech news today?" },
      { t: "Места поблизости и маршруты", say: "Find a pharmacy near me" },
      { t: "Искать в интернете", say: "Search the web for budget wireless earbuds" },
    ],
  },
  {
    group: "Расписание и будильники",
    items: [
      { t: "Напоминания с настоящим будильником", say: "Remind me at 6 pm to call Mum" },
      { t: "Таймеры и будильники в приложении «Часы»", say: "Set a timer for 10 minutes" },
      { t: "Расписание на сегодня", say: "What's on my agenda today?" },
    ],
  },
  {
    group: "Ваш ПК",
    items: [
      {
        t: "Выполнять задачи на сопряжённом ПК с Windows",
        say: "On my PC, open Notepad",
        note: "Сопрягите его в настройках ▸ Устройства.",
      },
    ],
  },
  {
    group: "Этот экран",
    items: [{ t: "Изменять стиль главного экрана", say: "Make the accent colour amber" }],
  },
];

const CAPABILITIES = [
  {
    group: "Разговор",
    items: [
      "Answer questions, explain, advise",
      "Render charts, tables, schedules and flowcharts",
      "Translate text, typed or from the camera",
      "Talk by wake word, Ctrl+Space, always-on listening, native voice, or chat",
      "Conversation mode: short, natural back-and-forth",
      "Speak with a British neural voice (offline Piper, or ElevenLabs)",
      "Attach an image or document in chat and ask about it",
    ],
  },
  {
    group: "Память",
    items: [
      "Remember durable facts about you across sessions",
      "Recall recent conversation context",
      "Forget facts on request",
    ],
  },
  {
    group: "Ваш компьютер",
    items: [
      "Открывать и закрывать приложения и папки",
      "Искать в интернете и открывать ссылки",
      "Увеличивать и уменьшать громкость, задавать точную громкость, отключать звук, управлять медиа",
      "Блокировать экран",
      "Читать буфер обмена по запросу",
    ],
  },
  {
    group: "Веб-браузер",
    items: [
      "Autopilot: give a whole task, like “play lofi on YouTube”, and it clicks and types until it's done",
      "Вы слышите результат, а не шаги",
      "Читать и кратко пересказывать страницу",
    ],
  },
  {
    group: "Автопилот рабочего стола",
    items: [
      "Drives desktop apps by their named controls (asks once)",
      "Focuses or launches the right window itself",
      "Kill switch: slam the mouse into the top-left corner, press Stop, or say “disarm”",
    ],
  },
  { group: "Питание (спрашивает заранее)", items: ["Shut down, restart, sleep, hibernate, log off"] },
  {
    group: "Создание и захват",
    items: [
      "Снимки экрана и QR-коды",
      "Создавать изображения (требуется ключ Gemini)",
      "Записывать аудио, веб-камеру или экран до остановки",
      "Создавать PDF из текста и открывать созданные файлы",
    ],
  },
  {
    group: "Чтение",
    items: [
      "Читать и кратко пересказывать PDF",
      "Показывать разрешённые папки и читать разрешённые текстовые файлы (спрашивает заранее)",
      "Просматривать экран и отвечать на вопросы о нём",
    ],
  },
  {
    group: "Внешний мир",
    items: [
      "Текущая погода и прогноз на несколько дней",
      "Места поблизости: еда, кафе, аптеки, банкоматы, заправки",
      "Маршруты и время в пути",
      "Последние заголовки новостей по темам",
    ],
  },
  {
    group: "Часы, напоминания и процедуры",
    items: [
      "Будильники и таймеры в приложении «Часы»",
      "Разовые напоминания (расписание и настоящий будильник)",
      "Повторяющиеся процедуры и голосовые сводки",
      "Управлять ежедневным расписанием",
    ],
  },
  {
    group: "Обучается и адаптируется",
    items: [
      "Playbooks: named multi-step recipes you teach it",
      "Restyle the HUD: colour, background, density",
      "Показывать, скрывать и переставлять панели голосом",
    ],
  },
  { group: "Приложения", items: ["Spotify: play, pause, next, previous, play a song"] },
];

// Everything an item says, for the search box.
const capText = (it) =>
  (typeof it === "string" ? it : [it.t, it.say, it.note].filter(Boolean).join(" ")).toLowerCase();

/** Ideas. On a phone your routines live here too: the home shows two of them to run. */
export function CapabilitiesOverlay({ open, onClose, onTry, status, runAction, onSend }) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const all = IS_MOBILE ? MOBILE_CAPABILITIES : CAPABILITIES;
  const caps = q
    ? all
        .map((c) =>
          c.group.toLowerCase().includes(q)
            ? c
            : { ...c, items: c.items.filter((it) => capText(it).includes(q)) },
        )
        .filter((c) => c.items.length)
    : all;
  return (
    <Sheet
      open={open}
      title={IS_MOBILE ? "Идеи" : "Возможности"}
      sub="Что можно попросить простыми словами — голосом или в чате"
      onClose={onClose}
    >
      <div className="sp-sheet">
        <label className="sp-search">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск возможностей JARVIS…"
            aria-label="Поиск возможностей"
          />
        </label>
        {!q && IS_MOBILE && runAction && (
          <div className="ph-routines">
            <RoutinesWidget status={status} runAction={runAction} onSend={onSend} />
            <StandingRemindersWidget runAction={runAction} />
            <LaterRemindersWidget runAction={runAction} />
            <MissionsWidget runAction={runAction} />
          </div>
        )}
        {!q && onTry && IS_MOBILE && (
          <p className="sp-lede">Нажмите на пример, чтобы поместить его в поле чата.</p>
        )}
        {caps.length === 0 && (
          <div className="sp-none">
            <span>Ничего не найдено по запросу «{query}».</span>
            {onTry && (
              <button type="button" className="btn btn--sm" onClick={() => onTry(query.trim())}>
                <Icon name="send" size={13} />
                Всё равно спросить JARVIS
              </button>
            )}
          </div>
        )}
        {caps.map((c) => (
          <Group key={c.group} title={c.group}>
            {c.items.map((it) => {
              const item = typeof it === "string" ? { t: it } : it;
              const body = (
                <>
                  <span className="sp-label">{item.t}</span>
                  {item.say && <span className="cap-say">“{item.say}”</span>}
                  {item.note && <span className="sp-desc">{item.note}</span>}
                </>
              );
              return item.say && onTry ? (
                <button
                  type="button"
                  key={item.t}
                  className="sp-field cap-row"
                  onClick={() => onTry(item.say)}
                  aria-label={`${item.t}. Попробовать: ${item.say}`}
                >
                  <span className="cap-text">{body}</span>
                  <Icon name="chat" size={18} className="cap-go" />
                </button>
              ) : (
                <div key={item.t} className="sp-field cap-row">
                  <span className="cap-text">{body}</span>
                </div>
              );
            })}
          </Group>
        ))}
      </div>
    </Sheet>
  );
}

/* ───────── Memory overlay — everything JARVIS has stored, with forget ─────────
   Port of the desktop's MemoryOverlay. The phone has no "learned routines" tab:
   verified workflows live in the Playbooks list with their status. */
const MEM_KINDS = [
  {
    key: "facts",
    kind: "fact",
    label: "О вас",
    color: "var(--ac)",
    note: "JARVIS reads these before every reply.",
  },
  {
    key: "playbooks",
    kind: "playbook",
    label: "Сценарии",
    color: "#6ee7a8",
    note: IS_MOBILE
      ? "Tasks you teach JARVIS by doing them once: record it, test-run it three times, then just say “run <name>”. Not your routines: those are on the home screen."
      : "Step-by-step recipes JARVIS learned for tasks. Not your routines: those are on the home screen. A playbook runs on its own only after three verified successes.",
  },
  {
    key: "conversations",
    kind: "conversation",
    label: "Сохранённые чаты",
    color: "#8fa9bd",
    note: "Past conversations. Open one to pick up where you left off.",
  },
  // Phone only: the phone's brain learns them (learnedPhrasings.ts).
  ...(IS_MOBILE
    ? [
        {
          key: "phrasings",
          kind: "phrasing",
          label: "Изученные формулировки",
          color: "#e8b86e",
          note: "Ways you say a quick command that JARVIS learned from its AI model's answers. Once the model has answered one the same way twice, it runs instantly with no model. Forget one if it does the wrong thing.",
        },
        {
          key: "choices",
          kind: "contactChoice",
          label: "Выбранные контакты",
          color: "#7fd3e0",
          note: "Which person you meant when a name matched several (“message Priya”). JARVIS offers that person first, “as before”, and still shows the card before anything is sent. Forget one to be asked again.",
        },
        {
          key: "approvals",
          kind: "approval",
          label: "Подтверждения",
          color: "#c49bf0",
          note: "What you usually approve: every Send, Call, phone task and PC action you said yes or no to, kept on this phone. Only a record for now. JARVIS still asks every time. Forget a row to clear its count.",
        },
      ]
    : []),
];
const PLAYBOOK_STATUS = {
  draft: "Справочный",
  candidate: "Обучение",
  promoted: "Проверенный",
  disabled: "Отключён",
};

const memTitle = (key, x) =>
  key === "facts"
    ? x.text
    : key === "conversations"
      ? x.title
      : key === "phrasings"
        ? x.said
        : key === "approvals"
          ? x.label
          : key === "choices"
            ? `${x.said} ${x.name}`
            : x.name;

/** A badge for the approval counts and streak. */
function approvalBadge(a) {
  if (!a.no) return `Всегда разрешать (${a.yes})`;
  if (!a.yes) return `Всегда запрещать (${a.no})`;
  return a.streak >= 2 ? `Разрешения подряд: ${a.streak}` : `${a.yes} да · ${a.no} нет`;
}

function memDate(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

function ruMessageCount(count) {
  const form = new Intl.PluralRules("ru").select(count);
  return `${count} ${form === "one" ? "сообщение" : form === "few" ? "сообщения" : "сообщений"}`;
}

export function MemoryOverlay({
  open,
  onClose,
  memory,
  currentCount = 0,
  onRemember,
  onForget,
  onOpenConversation,
  onOpenChat,
  onMemoryChanged,
  pcPaired = false,
}) {
  const [tab, setTab] = useState("facts");
  const [draft, setDraft] = useState("");
  const [digestOn, setDigestOn] = useState(digestEnabled);
  const [armed, setArmed] = useState(null); // id awaiting its confirming second tap
  const [focus, setFocus] = useState(null); // id picked on the timeline
  const [query, setQuery] = useState("");
  const [justSaved, setJustSaved] = useState(null); // playbook recorded a moment ago
  const mainRef = useRef(null);
  const m = memory || {};
  const lists = {
    facts: [...(m.facts || [])].reverse(),
    playbooks: m.playbooks || [],
    conversations: m.conversations || [],
    phrasings: m.phrasings || [],
    approvals: m.approvals || [],
    choices: m.choices || [],
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  // Without this, Android's back button left the app from Memory.
  useAndroidBack(open, onClose);

  // Scroll only the list pane — scrollIntoView would also scroll the HUD's
  // overflow:hidden ancestors and shift the whole stage sideways.
  useEffect(() => {
    const main = mainRef.current;
    const el = focus && main?.querySelector(`[data-mem="${CSS.escape(focus)}"]`);
    if (main && el) {
      main.scrollTo({ top: el.offsetTop - main.clientHeight / 3, behavior: "smooth" });
    }
  }, [focus, tab]);

  // Timeline: every dated memory as a tick between the oldest one and now.
  const now = m.now || 0; // set by listMemory (render must stay pure)
  const dated = MEM_KINDS.flatMap((k) => lists[k.key].filter((x) => x.ts).map((x) => ({ x, k })));
  const t0 = Math.min(now - 86400000, ...dated.map((d) => d.x.ts));
  const at = (ts) => `${((ts - t0) / (now - t0)) * 100}%`;

  const pick = (key) => {
    setTab(key);
    setFocus(null);
    setArmed(null);
    mainRef.current?.scrollTo(0, 0);
  };
  const forgetBtn = (kind, id, label = "Forget") => (
    <button
      type="button"
      className={`memx-forget ${armed === id ? "is-armed" : ""}`}
      onClick={() => {
        if (armed !== id) return setArmed(id);
        setArmed(null);
        onForget(kind, id);
      }}
      onBlur={() => armed === id && setArmed(null)}
    >
      {armed === id ? "Confirm" : label}
    </button>
  );
  const remember = (e) => {
    e.preventDefault();
    if (draft.trim()) {
      onRemember(draft.trim());
      setDraft("");
    }
  };
  const row = (id) => ({ "data-mem": id, className: focus === id ? "is-focus" : "" });
  const cur = MEM_KINDS.find((k) => k.key === tab);
  const q = query.trim().toLowerCase();
  const memText = (key, x) =>
    [memTitle(key, x), x.steps, x.does, ...(x.triggers || [])]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
  const list = q ? lists[tab].filter((x) => memText(tab, x).includes(q)) : lists[tab];
  const hits = q
    ? Object.fromEntries(
        MEM_KINDS.map((k) => [
          k.key,
          lists[k.key].filter((x) => memText(k.key, x).includes(q)).length,
        ]),
      )
    : null;

  return (
    <div className={`memx ${open ? "open" : ""}`} aria-hidden={!open}>
      <div className="memx-scrim" onClick={onClose} />
      <section className="memx-panel" role="dialog" aria-label="Память">
        <header className="memx-hd">
          <div className="memx-hd-txt">
            <span className="memx-kicker">ПАМЯТЬ</span>
            <h2 className="memx-title">{IS_MOBILE ? "Память" : "Что знает JARVIS"}</h2>
            <p className="memx-loc">
              {pcPaired ? "Хранится на этом телефоне и сопряжённом ПК." : "Хранится на этом телефоне."}
            </p>
          </div>
          <div className="memx-hd-tools">
            <label className="memx-search">
              <Icon name="search" size={15} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Поиск по памяти…"
                aria-label="Поиск по памяти"
              />
            </label>
            <button className="memx-close" onClick={onClose} aria-label="Закрыть память">
              <Icon name="close" size={18} />
            </button>
          </div>
        </header>

        <div className="memx-tl" aria-hidden="true">
          <div className="memx-tl-track">
            {dated.map(({ x, k }) => (
              <button
                key={`${k.key}-${x.id}`}
                tabIndex={-1}
                className="memx-tick"
                style={{ left: at(x.ts), "--kc": k.color }}
                title={`${k.label} · ${memDate(x.ts)} — ${memTitle(k.key, x)}`}
                onClick={() => {
                  setTab(k.key);
                  setFocus(x.id);
                  setArmed(null);
                }}
              />
            ))}
          </div>
          <div className="memx-tl-axis">
            {/* Before the first snapshot `now` is 0 and t0 a day before the epoch,
                which printed "Dec 31, 1969". */}
            <span>{memDate(now && t0)}</span>
            <span>Сегодня</span>
          </div>
        </div>

        <div className="memx-body">
          <nav className="memx-nav" aria-label="Разделы памяти">
            {MEM_KINDS.map((k) => (
              <button
                key={k.key}
                className={`memx-navbtn ${tab === k.key ? "is-on" : ""}`}
                aria-current={tab === k.key}
                onClick={() => pick(k.key)}
                style={{ "--kc": k.color }}
              >
                <span className="memx-sw" />
                <span className="memx-navl">{k.label}</span>
                <span className="memx-count">
                  {!memory
                    ? "–"
                    : hits
                      ? `${hits[k.key]}/${lists[k.key].length}`
                      : lists[k.key].length}
                </span>
              </button>
            ))}
            <p className="memx-navnote">
              Удаление необратимо. Можно также сказать: «забудь об этом…».
            </p>
          </nav>

          <div className="memx-main" ref={mainRef}>
            {IS_MOBILE && (
              <p className="memx-lede">
                {pcPaired
                  ? "Что знает JARVIS. Факты и сценарии доступны на сопряжённом ПК; удаление на телефоне или ПК удалит их везде."
                  : "Что знает JARVIS и хранит на этом телефоне. Удаление необратимо."}
              </p>
            )}
            <div className="memx-sec-hd">
              <h3>{cur.label}</h3>
              <p>{cur.note}</p>
            </div>

            {tab === "facts" && !q && (
              <form className="memx-add" onSubmit={remember}>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-label="Новый факт"
                  placeholder="То, что JARVIS должен всегда знать — например, я вегетарианец"
                  maxLength={300}
                />
                <button type="submit" disabled={!draft.trim()}>
                  Запомнить
                </button>
              </form>
            )}
            {tab === "facts" && !q && (
              <label className="memx-digest">
                <input
                  type="checkbox"
                  checked={digestOn}
                  onChange={(e) => {
                    setDigestEnabled(e.target.checked);
                    setDigestOn(e.target.checked);
                  }}
                />
                <span>
                  Каждую ночь сохранять из ваших бесед важное (только ваши слова, не более пяти фактов){IS_MOBILE ? " — пока телефон заряжается" : ""}
                </span>
              </label>
            )}

            {tab === "playbooks" && IS_MOBILE && !q && (
              <>
                <RecordDemonstration
                  onSaved={(id) => {
                    setJustSaved(id || null);
                    onMemoryChanged?.();
                  }}
                />
                <LearnFromTasks
                  onSaved={(id) => {
                    setJustSaved(id || null);
                    onMemoryChanged?.();
                  }}
                />
              </>
            )}

            {tab === "conversations" && currentCount > 0 && !q && (
              <div className="memx-row memx-row--current">
                <span className="memx-text">Этот разговор</span>
                <span className="memx-meta">{ruMessageCount(currentCount)}</span>
                <button type="button" className="memx-open" onClick={onOpenChat}>
                  Открыть
                </button>
              </div>
            )}

            {!memory && <p className="memx-empty">Чтение памяти…</p>}
            {memory && q && list.length === 0 && (
              <p className="memx-empty">
                В разделе «{cur.label.toLowerCase()}» нет совпадений по запросу «{query}».
                {MEM_KINDS.filter((k) => k.key !== tab && hits[k.key]).map((k) => (
                  <button
                    key={k.key}
                    type="button"
                    className="memx-jump"
                    onClick={() => pick(k.key)}
                  >
                    {hits[k.key]} в разделе «{k.label}»
                  </button>
                ))}
              </p>
            )}
            {memory && !q && list.length === 0 && (
              <p className="memx-empty">
                {
                  {
                    facts: "Nothing yet. Tell JARVIS “remember that…”, or add something above.",
                    playbooks: IS_MOBILE
                      ? "No playbooks. Record one above: do a task once and JARVIS learns it."
                      : "No playbooks. Teach one by saying “learn a playbook called…”.",
                    conversations:
                      "No saved chats. Starting a new chat saves the current one here.",
                    phrasings:
                      "Nothing learned yet. When the AI model answers a quick command said your own way, JARVIS notes it here.",
                    choices:
                      "No picks yet. When a name matches two people and you choose one, JARVIS keeps that choice here.",
                    approvals:
                      "No answers yet. Each time you tap Send, Call, Approve or Deny on a JARVIS card, it's noted here.",
                  }[tab]
                }
              </p>
            )}

            <ul className="memx-list">
              {tab === "facts" &&
                list.map((f) => (
                  <li key={f.id} {...row(f.id)}>
                    <div className="memx-row">
                      <span className="memx-text">{f.text}</span>
                      <span className="memx-meta">{memDate(f.ts)}</span>
                      {forgetBtn("fact", f.id)}
                    </div>
                  </li>
                ))}

              {tab === "playbooks" &&
                list.map((p) => (
                  <li key={p.id} {...row(p.id)}>
                    <div className="memx-card">
                      <div className="memx-row">
                        <span className="memx-name">{p.name}</span>
                        <span className="memx-badge">{PLAYBOOK_STATUS[p.status] || p.status}</span>
                        <span className="memx-meta">{memDate(p.ts)}</span>
                        {forgetBtn("playbook", p.id, "Удалить")}
                      </div>
                      {p.triggers.length > 0 && (
                        <div className="memx-trig">
                          <span>Когда вы говорите</span>
                          {p.triggers.map((t) => (
                            <em key={t}>{t}</em>
                          ))}
                        </div>
                      )}
                      {p.steps && <p className="memx-steps">{p.steps}</p>}
                      {p.app && <span className="memx-meta">в приложении {p.app}</span>}
                      {IS_MOBILE && p.runnable && (
                        <PlaybookDetails
                          playbook={p}
                          justSaved={p.id === justSaved}
                          onChanged={onMemoryChanged}
                        />
                      )}
                    </div>
                  </li>
                ))}

              {tab === "phrasings" &&
                list.map((p) => (
                  <li key={p.id} {...row(p.id)}>
                    <div className="memx-row">
                      <span className="memx-text">
                        “{p.said}” → {p.does}
                      </span>
                      <span className="memx-badge">{p.learned ? "Изучено" : "Видели один раз"}</span>
                      <span className="memx-meta">{memDate(p.ts)}</span>
                      {forgetBtn("phrasing", p.id)}
                    </div>
                  </li>
                ))}

              {tab === "approvals" &&
                list.map((a) => (
                  <li key={a.id} {...row(a.id)}>
                    <div className="memx-row">
                      <span className="memx-text">{a.label}</span>
                      <span className="memx-badge">{approvalBadge(a)}</span>
                      <span className="memx-meta">{memDate(a.ts)}</span>
                      {forgetBtn("approval", a.id)}
                    </div>
                  </li>
                ))}

              {tab === "choices" &&
                list.map((c) => (
                  <li key={c.id} {...row(c.id)}>
                    <div className="memx-row">
                      <span className="memx-text">
                        “{c.said}” → {c.name}
                      </span>
                      <span className="memx-meta">{memDate(c.ts)}</span>
                      {forgetBtn("contactChoice", c.id)}
                    </div>
                  </li>
                ))}

              {tab === "conversations" &&
                list.map((c) => (
                  <li key={c.id} {...row(c.id)}>
                    <div className="memx-row">
                      <span className="memx-text">{c.title}</span>
                      <span className="memx-meta">
                        {ruMessageCount(c.count)} · {memDate(c.ts)}
                      </span>
                      {forgetBtn("conversation", c.id, "Удалить")}
                      <button
                        type="button"
                        className="memx-open"
                        onClick={() => onOpenConversation(c.id)}
                      >
                        Открыть
                      </button>
                    </div>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ───────── Device (phone) / Power (desktop) ───────── */
/** "WIFI" / "4G" / "OFFLINE" … from deviceTelemetry → a readout for the Wi-Fi row. */
function networkReadout(label) {
  if (!label) return null;
  if (label === "WIFI") return { text: "По Wi-Fi", tone: "on" };
  if (/^[2-5]G$/.test(label)) return { text: `On ${label}`, tone: "on" };
  if (label === "OFFLINE") return { text: "Не в сети", tone: "warn" };
  return null;
}

export function PowerOverlay({ open, onClose, runAction, d = {}, appControlOn, onOpenAppControl }) {
  const [note, setNote] = useState(null); // result of an action that stays in the sheet
  // Rows that open an Android settings screen leave JARVIS — close first.
  const openSettings = (target) => {
    onClose();
    runAction({ type: "system", target });
  };
  const power = (command) => {
    onClose();
    runAction({ type: "power", command });
  };

  if (!IS_MOBILE) {
    return (
      <Sheet open={open} title="Питание" sub="Блокировка, сон, перезапуск…" onClose={onClose}>
        <div className="sp-sheet">
          <Group title="Этот ПК">
            <ActionRow icon="lock" title="Заблокировать" onClick={() => power("lock")} />
            <ActionRow icon="moon" title="Спящий режим" onClick={() => power("sleep")} />
          </Group>
          <Group title="Спрашивает перед выполнением">
            <ActionRow icon="restart" title="Перезапустить" onClick={() => power("restart")} />
            <ActionRow
              icon="moon"
              title="Гибернация"
              desc="Сохраняет сеанс, затем выключает компьютер."
              onClick={() => power("hibernate")}
            />
            <ActionRow icon="logout" title="Выйти из системы" onClick={() => power("logoff")} />
            <ActionRow icon="power" title="Выключить" danger onClick={() => power("shutdown")} />
          </Group>
        </div>
      </Sheet>
    );
  }

  const net = networkReadout(d.linkLabel);
  const pct = d.batteryPct;
  const battery =
    pct == null
      ? null
      : {
          text: `${Math.round(pct)}%${d.charging ? ", charging" : ""}`,
          tone: pct < 20 && !d.charging ? "warn" : "on",
        };

  return (
    <Sheet open={open} title="Устройство" sub="Wi-Fi, звук, батарея и управление приложениями" onClose={onClose}>
      <div className="sp-sheet">
        <Group title="Подключения">
          <ActionRow
            icon="wifi"
            title="Wi-Fi"
            readout={net?.text}
            tone={net?.tone}
            leaves
            onClick={() => openSettings("wifi")}
          />
          <ActionRow
            icon="bluetooth"
            title="Bluetooth"
            leaves
            onClick={() => openSettings("bluetooth")}
          />
        </Group>
        <Group title="Звук">
          <ActionRow
            icon="volumeOff"
            title="Отключить звук медиа"
            desc="Устанавливает нулевую громкость музыки и видео. Звонки и будильники по-прежнему звучат."
            onClick={async () => setNote(await runAction({ type: "power", command: "mute" }))}
          />
          {note?.summary && (
            <div className="sp-field">
              <span className={`sp-desc ${note.ok === false ? "skill-err" : "skill-out"}`}>
                {note.summary}
              </span>
            </div>
          )}
          <ActionRow
            icon="volume"
            title="Настройки звука"
            leaves
            onClick={() => openSettings("sound")}
          />
        </Group>
        <Group title="Батарея">
          <ActionRow
            icon="battery"
            title="Настройки батареи"
            readout={battery?.text}
            tone={battery?.tone}
            leaves
            onClick={() => openSettings("battery")}
          />
        </Group>
        <Group title="Телефон">
          <ActionRow
            icon="hand"
            title="Управление приложениями"
            desc="Позволяет JARVIS нажимать и вводить текст в других приложениях. Включите JARVIS в разделе специальных возможностей."
            readout={appControlOn == null ? undefined : appControlOn ? "Вкл." : "Выкл."}
            tone={appControlOn ? "on" : "warn"}
            leaves
            onClick={() => {
              onClose();
              if (onOpenAppControl) onOpenAppControl();
              else runAction({ type: "open_a11y_settings" });
            }}
          />
          <ActionRow
            icon="settings"
            title="Все настройки"
            leaves
            onClick={() => openSettings("settings")}
          />
        </Group>
        <p className="sp-desc sp-sheet-note">
          Android не позволяет приложениям выключать или перезагружать телефон.
        </p>
      </div>
    </Sheet>
  );
}

/* ───────── Conversation ───────── */
// One message, memoized: during streaming only the live message's object identity
// changes (useWebSocket replaces just that entry), so finalized messages skip both
// re-render and ResponseRenderer's re-parse. runAction is a stable useCallback.
const AGENT_SAYS = { handover: "передаёт это", ask: "спрашивает", answer: "отвечает" };

// One agent talking to another (brain/agents.ts agentMessage): the phone handing work
// to the PC's agents and what they hand back, in both agents' colours.
function AgentMessage({ m }) {
  const from = agentById(m.from);
  const to = agentById(m.to);
  const who = (a) => (
    <span className="agentmsg-who" style={{ "--agent": a.color }}>
      <span className="agent-dot" aria-hidden="true" />
      {a.name} агент{a.pc && a.id !== "research" ? " (ПК)" : ""}
    </span>
  );
  return (
    <div
      className={`cv-msg cv-msg--agents agentmsg--${m.kind}`}
      style={{ "--from": from.color, "--to": to.color }}
    >
      <div className="agentmsg-hd">
        {who(from)}
        <span className="agentmsg-says">{AGENT_SAYS[m.kind] || "→"}</span>
        {who(to)}
      </div>
      <div className="cv-bubble agentmsg-bubble">
        {m.text}
        {m.items?.length > 0 && (
          <ul className="agentmsg-items">
            {m.items.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const ChatMessage = memo(function ChatMessage({
  m,
  pos = "start",
  runAction,
  onCopy,
  onSetupProvider,
  onOpenTasks,
  onStopTask,
}) {
  if (m.role === "agents") return <AgentMessage m={m} />;
  if (m.streaming && !m.text && !m.toolActivity?.length) return null;
  const user = m.role === "user";
  return (
    <div className={`cv-msg cv-msg--${user ? "user" : "jarvis"} cv-msg--${pos}`}>
      <span className="sp-sr">{user ? "You:" : "JARVIS:"}</span>
      {!user && pos === "start" && (
        <div className="cv-who" aria-hidden="true">
          <span className="cv-orb" />
          JARVIS
        </div>
      )}
      <div className={`cv-bubble${m.streaming ? " cv-bubble--live" : ""}`}>
        {user ? (
          <>
            {m.image && <img className="cv-photo" src={m.image} alt="Прикреплённое фото" />}
            {m.text}
          </>
        ) : (
          <>
            <ChatToolActivity
              rows={m.toolActivity}
              finished={m.finalized === true}
              onOpenTasks={onOpenTasks}
              onStopTask={onStopTask}
            />
            {m.activityUnavailable && (
              <p className="chat-tools-overview">Сохранённая активность инструмента больше недоступна.</p>
            )}
            <ResponseRenderer text={m.text} actions={m.actions} runAction={runAction} />
          </>
        )}
      </div>
      {!user && onSetupProvider && (
        <div className="cv-provider-setup">
          <button type="button" className="sp-btn sp-btn--primary" onClick={onSetupProvider}>
            Настроить ИИ-провайдера
          </button>
          <p>Ваш разговор останется здесь. Закройте настройки, чтобы вернуться, затем отправьте запрос повторно.</p>
        </div>
      )}
      {!user && !m.streaming && m.text && onCopy && (
        <button
          type="button"
          className="cv-copy"
          onClick={() => onCopy(m.text)}
          aria-label="Копировать ответ"
        >
          <Icon name="copy" size={14} />
          Копировать
        </button>
      )}
    </div>
  );
});

// Where a message sits in a run from one speaker: the first of a run carries the
// speaker label and extra space above; the rest tuck in under it.
function chatPos(messages, i) {
  const prev = messages[i - 1];
  const m = messages[i];
  const same = prev && prev.role === m.role && m.role !== "agents";
  return same ? "cont" : "start";
}

// Relative "time ago" for the history list (ts is epoch seconds).
function timeAgo(ts) {
  if (!ts) return "";
  const s = Math.max(0, Math.floor(Date.now() / 1000 - ts));
  if (s < 60) return "только что";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} мин. назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ч назад`;
  const d = Math.floor(h / 24);
  if (d < 7) {
    if (d === 1) return "вчера";
    const form = new Intl.PluralRules("ru").select(d);
    return `${d} ${form === "few" ? "дня" : "дней"} назад`;
  }
  return `${Math.floor(d / 7)} нед. назад`;
}

// Starters for an empty chat: one tap sends it. The first three run at once with no AI
// model (directCommands.ts).
const STARTERS = [
  "Включить фонарик",
  "Установить таймер на 5 минут",
  "Open YouTube",
  "Что ты умеешь?",
];

/** The agent row (brain/agents.ts): one chip per agent, each in its own colour; the PC's
 *  agents only while a PC is paired. Scrolls sideways. */
export function AgentRow({ active = "auto", pcPaired, onPick }) {
  const rowRef = useRef(null);
  // Keep the picked chip in view when the row is narrower than it.
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector(".is-on");
    if (chip)
      row.scrollLeft = Math.max(0, chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2);
  }, [active]);
  return (
    <div className="agent-row" role="radiogroup" aria-label="Агент" ref={rowRef}>
      {agentsFor(pcPaired).map((a) => (
        <button
          key={a.id}
          type="button"
          role="radio"
          aria-checked={active === a.id}
          className={`agent-chip${active === a.id ? " is-on" : ""}`}
          style={{ "--agent": a.color }}
          title={`${a.hint} — or type @${a.handle}`}
          onClick={() => onPick?.(a.id)}
        >
          <span className="agent-dot" aria-hidden="true" />
          {a.name}
          {a.pc && a.id !== "research" && <span className="agent-pc">ПК</span>}
        </button>
      ))}
    </div>
  );
}

export function ChatOverlay({
  onOpenTasks,
  onStopTask,
  providerRequired = false,
  onSetupProvider,
  open,
  onClose,
  status,
  messages = [],
  onSend,
  onWarm,
  onStop,
  onUpload,
  runAction,
  onNotify,
  conversations = [],
  onNewChat,
  onOpenConversation,
  onDeleteConversation,
  onRefreshConversations,
  onClearConversations,
  prefill, // {text, n}: text to drop into the box (from Capabilities); n makes repeats count
  historyAsk, // {n}: the home's Recent chats; opens on the history list; n makes repeats count
  onListen, // phone: the composer's mic (the HUD's mic button is hidden under this sheet)
  conversationMode,
  onConversationMode,
  agentMode = false, // the agent row (brain/agents.ts) and the header's Agents switch
  activeAgent = "auto",
  pcPaired = false,
  wakeOn = false,
  onPickAgent,
  onToggleAgents,
}) {
  const [draft, setDraft] = useState("");
  const [histOpen, setHistOpen] = useState(false);
  const [histQuery, setHistQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null); // id awaiting its confirming second tap
  const bodyRef = useRef(null);
  const fileRef = useRef(null);
  const inputRef = useRef(null);

  // A Capabilities example lands in the box, ready to edit or send. Adjusted while
  // rendering (not in an effect) so the box never paints with the old draft first.
  const [seenPrefill, setSeenPrefill] = useState(prefill);
  if (prefill !== seenPrefill) {
    setSeenPrefill(prefill);
    if (prefill?.text) {
      setDraft(prefill.text);
      setHistOpen(false);
    }
  }
  useEffect(() => {
    if (open && prefill?.text) inputRef.current?.focus();
  }, [open, prefill]);
  // The home's Recent chats opens this sheet on its list of saved chats.
  const [seenHistoryAsk, setSeenHistoryAsk] = useState(historyAsk);
  if (historyAsk !== seenHistoryAsk) {
    setSeenHistoryAsk(historyAsk);
    if (historyAsk) {
      setConfirmClear(false);
      setConfirmDel(null);
      setHistQuery("");
      setHistOpen(true);
    }
  }

  const startNewChat = () => {
    onNewChat?.();
    setHistOpen(false);
  };
  const showHistory = () => {
    setConfirmClear(false);
    setConfirmDel(null);
    setHistQuery("");
    onRefreshConversations?.();
    setHistOpen(true);
  };
  const openConv = (id) => {
    onOpenConversation?.(id);
    setHistOpen(false);
  };
  // Two taps so a stray one can't wipe the whole archive.
  const clearAll = () => {
    if (!confirmClear) return setConfirmClear(true);
    onClearConversations?.();
    setConfirmClear(false);
  };

  const pickFile = (e) => {
    const file = e.target.files?.[0];
    if (file && onUpload) onUpload(file, draft.trim());
    setDraft("");
    e.target.value = ""; // allow re-selecting the same file
  };

  // The composer grows with what is typed, up to a few lines.
  useEffect(() => {
    const el = inputRef.current;
    if (!el?.style) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [draft, open, histOpen]);

  // Follow the newest message — unless you scrolled up to read; then a "Последние" pill
  // brings you back instead of yanking the page on every streamed token.
  const stick = useRef(true);
  const [atBottom, setAtBottom] = useState(true);
  useEffect(() => {
    const el = bodyRef.current;
    if (!el?.addEventListener) return;
    const onScroll = () => {
      const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
      stick.current = near;
      setAtBottom(near);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [open, histOpen]);
  useEffect(() => {
    stick.current = true;
  }, [open, histOpen]);
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    if (messages.at(-1)?.role === "user") stick.current = true;
    if (stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, status, open, histOpen]);
  const jumpToLatest = () => {
    const el = bodyRef.current;
    if (el?.scrollTo) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  // Mid-request (thinking/working, or a message still streaming): Stop replaces Send and
  // the draft stays put, since the brain takes no new message then. While the reply is
  // only being read out, a typed message goes: sending stops the reading (useChatTurns).
  const working =
    status === "thinking" || status === "working" || messages.some((m) => m.streaming);
  const busy = working || status === "speaking";

  const send = (text = draft) => {
    const t = text.trim();
    if (!t || working) return;
    setDraft("");
    // Not sent after all (the reading wouldn't stop in time): the draft comes back.
    void Promise.resolve(onSend(t)).then((sent) => {
      if (sent === false) setDraft((now) => now || t);
    });
  };
  const copy = useCallback(
    (text) => {
      navigator.clipboard
        ?.writeText(text)
        .then(() => onNotify?.("Copied"))
        .catch(() => {});
    },
    [onNotify],
  );
  const hq = histQuery.trim().toLowerCase();
  const shownConvs = hq
    ? conversations.filter((c) => (c.title || "").toLowerCase().includes(hq))
    : conversations;

  if (histOpen) {
    return (
      <Sheet
        open={open}
        title="Недавние чаты"
        onClose={onClose}
        onBack={() => setHistOpen(false)}
        backLabel="Разговор"
      >
        <div className="sp-sheet">
          <h2 className="sp-page-title">Недавние чаты</h2>
          <button type="button" className="sp-btn cv-newchat" onClick={startNewChat}>
            <Icon name="plus" size={16} />
            Новый чат
          </button>
          {conversations.length > 0 && (
            <label className="sp-search">
              <Icon name="search" size={16} />
              <input
                type="search"
                value={histQuery}
                onChange={(e) => setHistQuery(e.target.value)}
                placeholder="Поиск сохранённых чатов…"
                aria-label="Поиск сохранённых чатов"
              />
            </label>
          )}
          {conversations.length === 0 ? (
            <StateMessage variant="empty" icon="history" title="Сохранённых чатов пока нет">
              Начните новый чат — текущий сохранится здесь.
            </StateMessage>
          ) : shownConvs.length === 0 ? (
            <p className="sp-none">Нет сохранённого чата, соответствующего «{histQuery}».</p>
          ) : (
            <Group title="Сохранённые чаты">
              {shownConvs.map((c) => (
                <div key={c.id} className="sp-field cv-hist-row">
                  <button type="button" className="cv-hist-open" onClick={() => openConv(c.id)}>
                    <span className="sp-label">{c.title}</span>
                    <span className="sp-desc">
                      {timeAgo(c.ts)}
                      {c.count ? `, ${c.count} ${new Intl.PluralRules("ru").select(c.count) === "one" ? "сообщение" : new Intl.PluralRules("ru").select(c.count) === "few" ? "сообщения" : "сообщений"}` : ""}
                    </span>
                  </button>
                  {/* Two taps, as on the desktop: a stray one can't lose a chat. */}
                  <button
                    type="button"
                    className={`cv-hist-del${confirmDel === c.id ? " is-armed" : ""}`}
                    aria-label={
                      confirmDel === c.id
                        ? `Нажмите ещё раз, чтобы удалить «${c.title}»`
                        : `Удалить «${c.title}»`
                    }
                    onClick={() => {
                      if (confirmDel !== c.id) return setConfirmDel(c.id);
                      setConfirmDel(null);
                      onDeleteConversation?.(c.id);
                    }}
                    onBlur={() => confirmDel === c.id && setConfirmDel(null)}
                  >
                    {confirmDel === c.id ? "Удалить?" : <Icon name="trash" size={17} />}
                  </button>
                </div>
              ))}
            </Group>
          )}
          {conversations.length > 0 && (
            <button
              type="button"
              className={`sp-btn sp-btn--danger cv-clearall ${confirmClear ? "is-armed" : ""}`}
              onClick={clearAll}
              onBlur={() => setConfirmClear(false)}
            >
              {confirmClear ? "Нажмите ещё раз, чтобы удалить всё" : "Удалить все сохранённые чаты"}
            </button>
          )}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      title="Разговор"
      sub={
        messages.length
          ? `${messages.length} message${messages.length === 1 ? "" : "s"} in this chat`
          : "A new chat"
      }
      onClose={onClose}
      className="sp--chat"
      bodyRef={bodyRef}
      actions={
        <>
          {onConversationMode && (
            <HeaderButton
              icon="talk"
              label={
                conversationMode
                  ? "Режим разговора включён: короткие естественные ответы"
                  : "Режим разговора: короткие естественные ответы"
              }
              pressed={Boolean(conversationMode)}
              onClick={() => onConversationMode(!conversationMode)}
            />
          )}
          {onToggleAgents && (
            <HeaderButton
              icon="route"
              label={agentMode ? "Агенты включены: выберите ниже" : "Агенты: выберите, кто обработает запрос"}
              pressed={agentMode}
              onClick={onToggleAgents}
            />
          )}
          <HeaderButton icon="history" label="Недавние чаты" onClick={showHistory} />
          <HeaderButton icon="plus" label="Новый чат (текущий сохранится)" onClick={startNewChat} />
        </>
      }
      footer={
        <div className="cv-foot-stack">
          {/* The header's speech-bubble button has no words of its own on a phone (no
              hover), so the mode says itself here while it is on, with a way out. */}
          {conversationMode && onConversationMode && (
            <div className="cv-mode" role="status">
              <span>Режим разговора включён: короткие естественные ответы</span>
              <button type="button" onClick={() => onConversationMode(false)}>
                Выключить
              </button>
            </div>
          )}
          {agentMode && <AgentRow active={activeAgent} pcPaired={pcPaired} onPick={onPickAgent} />}
          <div className="cv-compose">
            {onUpload && (
              <>
                {/* The phone takes any file and sorts it after (useBrain sendUpload): Android
                    reports .md and .csv as octet-stream, so a type filter would grey them out. */}
                <input
                  ref={fileRef}
                  type="file"
                  accept={IS_MOBILE ? undefined : "image/*,.pdf,.txt,.md,.csv,.json,.log"}
                  onChange={pickFile}
                  hidden
                />
                <button
                  type="button"
                  className="cv-attach"
                  aria-label={IS_MOBILE ? "Прикрепить фото или файл" : "Прикрепить изображение или документ"}
                  title={IS_MOBILE ? "Прикрепить фото или файл" : "Прикрепить изображение или документ"}
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                >
                  <Icon name="paperclip" size={20} />
                </button>
              </>
            )}
            <textarea
              ref={inputRef}
              rows={1}
              className="sp-input cv-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onFocus={onWarm}
              onKeyDown={(e) => {
                // Enter sends; Shift+Enter (or a composing IME) keeps typing.
                if (e.key !== "Enter" || e.shiftKey || e.nativeEvent?.isComposing) return;
                e.preventDefault?.();
                send();
              }}
              placeholder={
                agentMode && activeAgent !== "auto"
                  ? `Message the ${agentById(activeAgent).name} agent`
                  : "Сообщение JARVIS (@ для агентов)"
              }
              enterKeyHint="send"
              aria-label="Сообщение JARVIS"
            />
            {busy && onStop && (working || !draft.trim()) ? (
              <button
                type="button"
                className="cv-send cv-send--stop"
                aria-label="Остановить"
                onClick={onStop}
              >
                <Icon name="stop" size={18} />
              </button>
            ) : IS_MOBILE && onListen && (status === "listening" || !draft.trim()) ? (
              // Empty box → talk instead; tapping again while listening sends what was said.
              <button
                type="button"
                className={`cv-send ${status === "listening" ? "cv-send--listening" : ""}`}
                aria-label={status === "listening" ? "Остановить и отправить" : "Говорить"}
                onClick={onListen}
              >
                <Icon name={status === "listening" ? "stop" : "mic"} size={19} />
              </button>
            ) : (
              <button
                type="button"
                className="cv-send"
                aria-label="Отправить"
                disabled={!draft.trim()}
                onClick={() => send()}
              >
                <Icon name="send" size={19} />
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="cv" aria-live="polite">
        {messages.map((m, i) => (
          <ChatMessage
            key={m.id}
            m={m}
            pos={chatPos(messages, i)}
            runAction={runAction}
            onCopy={copy}
            onOpenTasks={onOpenTasks}
            onStopTask={onStopTask}
            onSetupProvider={
              providerRequired &&
              m === messages.at(-1) &&
              messages.some((item) => item.role === "user")
                ? onSetupProvider
                : undefined
            }
          />
        ))}
        {/* Until you've said something — the launch greeting alone used to hide these. */}
        {!messages.some((m) => m.role === "user") && (
          <div className="cv-empty">
            {messages.length === 0 && (
              <>
                <span className="cv-hero" aria-hidden="true">
                  <span className="cv-orb cv-orb--hero" />
                </span>
                <p className="cv-empty-title">Готов к работе, сэр.</p>
              </>
            )}
            <p className="sp-desc">
              {wakeOn
                ? "Ask me anything — type below, tap the mic, or say “Hey Jarvis”."
                : "Ask me anything — type below or tap the mic."}
            </p>
            <div className="cv-starters">
              {STARTERS.map((t) => (
                <button key={t} type="button" className="cv-starter" onClick={() => send(t)}>
                  <Icon name="chevRight" size={14} />
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
        {status === "thinking" && (
          <div
            className={`cv-msg cv-msg--jarvis ${messages.at(-1)?.role === "jarvis" ? "cv-msg--cont" : "cv-msg--start"}`}
          >
            <span className="sp-sr">JARVIS думает</span>
            <div className="cv-typing" aria-hidden="true">
              <span className="cv-orb cv-orb--live" />
              <span className="cv-typing-label">Думаю</span>
              <span className="cv-dots">
                <i />
                <i />
                <i />
              </span>
            </div>
          </div>
        )}
        {!atBottom && (
          <button type="button" className="cv-jump" onClick={jumpToLatest}>
            <Icon name="arrowDown" size={15} />
            К последнему сообщению
          </button>
        )}
      </div>
    </Sheet>
  );
}
