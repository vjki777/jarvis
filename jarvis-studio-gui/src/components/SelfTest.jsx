// SelfTest.jsx — Settings ▸ Diagnostics: the self-test (MASTERPLAN F0), its overnight run
// (idea 11, SelfTestNight.kt) and the typed-intent log (F5's first step). The button's
// checks change nothing on the phone; the overnight run steps the media volume once and
// puts it back; the log steers nothing. Their files leave the phone only through Share.
import { useEffect, useState } from "react";
import { artifactAction } from "../brain/platform";
import { clearIntentLog, intentEntries, intentSummary } from "../brain/intentLog";
import { nightlySelfTest } from "../brain/selfTest";
import { Field, Group, More, Toggle } from "./Sheet";

const MARK = { passed: "✓", failed: "✕", skipped: "–" };
const STATUS_LABEL = { passed: "Пройдено", failed: "Не пройдено", skipped: "Пропущено" };

function share(name, data) {
  return artifactAction("share", name, JSON.stringify(data, null, 2));
}

function Results({ results }) {
  return (
    <ul className="sp-selftest">
      {results.map((c) => (
        <li key={c.id} className={`sp-selftest-${c.status}`}>
          <span aria-label={STATUS_LABEL[c.status] || c.status}>{MARK[c.status]}</span> <strong>{c.title}</strong>
          {" — "}
          {c.detail}
        </li>
      ))}
    </ul>
  );
}

/** Today's local date, as the phone names a night ("2026-12-16"). */
function localDate(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "Last night" for the night that ended this morning, else the night's date. */
function nightLabel(night, today) {
  if (night === today) return "Прошлой ночью";
  const [y, m, d] = String(night ?? "")
    .split("-")
    .map(Number);
  if (!y || !m || !d) return "Последний запуск";
  const when = new Date(y, m - 1, d).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
  return `Ночь ${when}`;
}

/** "9 passed, 1 skipped": only the counts that aren't zero. */
function counts(t) {
  const parts = [
    [t.passed, "пройдено"],
    [t.failed, "не пройдено"],
    [t.skipped, "пропущено"],
  ]
    .filter(([n]) => n > 0)
    .map(([n, word]) => `${n} ${word}`);
  return parts.length ? parts.join(", ") : "ничего не выполнено";
}

/** The overnight switch (SelfTestNight.kt) and the last night it kept. Null off the phone;
 *  on the phone, a switch that can't be read says so instead of vanishing. */
function Overnight({ now = () => new Date(), onPhone = false }) {
  const [state, setState] = useState(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void nightlySelfTest("get").then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, []);
  if (state === null && onPhone)
    return (
      <div className="sp-field">
        <p className="sp-desc" role="status">
          Не удалось прочитать переключатель ночной самопроверки на телефоне. Закройте и снова откройте
          настройки, чтобы повторить попытку.
        </p>
      </div>
    );
  if (!state) return null;
  const set = async (on) => {
    setBusy(true);
    const next = await nightlySelfTest(on ? "on" : "off");
    if (next) setState(next);
    setBusy(false);
  };
  const last = state.nights[0];
  const t = last?.self_test;
  return (
    <>
      <Toggle
        label="Также запускать ночью"
        hint={
          state.enabled
            ? "Включено. Раз в ночь с 1 до 5 часов, пока телефон заряжается без использования и JARVIS закрыт. Уведомление утром — только если что-то не пройдено."
            : "Выключено. При включении JARVIS будет раз в ночь (с 1 до 5 часов), пока телефон заряжается без использования, выполнять безопасные проверки без наблюдения и хранить здесь результаты последних 7 ночей."
        }
        checked={state.enabled}
        onChange={(on) => {
          if (!busy) void set(on);
        }}
      />
      {t && (
        <div className="sp-field">
          <p className="sp-desc" role="status">
            {nightLabel(t.night, localDate(now()))}: {counts(t)}.
          </p>
          <More label="Что проверялось">
            <Results results={t.results} />
          </More>
          <button
            type="button"
            className="sp-btn"
            onClick={() => void share(`jarvis-self-test-${t.night || "night"}.json`, last)}
          >
            Поделиться результатами за эту ночь
          </button>
        </div>
      )}
      <div className="sp-field">
        <More label="Что выполняется ночью">
          Без света, звука, вибрации и включения экрана: фонарик, таймер, подключения к ТВ и ПК,
          а также сценарии отмечаются как пропущенные с указанием причины. Проверяются те же разрешения,
          ключевое слово активации и ключи, что и кнопкой; ядро принятия решений вызывается через JNI,
          громкость мультимедиа один раз изменяется (только если ничего не воспроизводится), затем
          считывается и восстанавливается. Не более одного запуска за ночь; прерванная ночь повторно
          не запускается. Модель не вызывается.
        </More>
      </div>
    </>
  );
}

/** `onRun(inputs)` runs the checks (useBrain selfTest); absent off the phone. `onPhone`:
 *  running in the phone app, where an unreadable overnight switch is an error to show.
 *  `now` is for tests. */
export function SelfTestGroup({ onRun, sysInfo, pcState, now, onPhone = false }) {
  const [running, setRunning] = useState(false);
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  if (!onRun) return null;
  const run = async () => {
    setRunning(true);
    setError("");
    try {
      setFile(await onRun({ sysInfo, pcState: pcState || "" }));
    } catch (err) {
      setError(String(err?.message || err));
    } finally {
      setRunning(false);
    }
  };
  const t = file?.self_test;
  return (
    <Group title="Самопроверка">
      <Field hint="Десять проверок, для которых ничего не нужно делать и которые ничего не меняют на телефоне: ядро, хранилище, мост Android, разрешения, ключевое слово активации, ваши ключи, один запуск инструмента (время) и подключение к ПК.">
        <button type="button" className="sp-btn" onClick={run} disabled={running}>
          {running ? "Выполняется…" : t ? "Запустить снова" : "Запустить самопроверку"}
        </button>
      </Field>
      <Overnight now={now} onPhone={onPhone} />
      {error && (
        <div className="sp-field">
          <p className="sp-desc">Не удалось выполнить самопроверку: {error}</p>
        </div>
      )}
      {t && (
        <>
          {/* Inside a field: straight in the card, the rows sat flush with its edge
              (device run 2026-12-17). */}
          <div className="sp-field">
            <p className="sp-desc" role="status">
              {t.passed} пройдено, {t.failed} не пройдено, {t.skipped} пропущено.
            </p>
            <Results results={t.results} />
          </div>
          <Field hint="Сохранено в формате JSON, похожем на журнал свидетельств основы. Это не текущие запуски: проверка основы их не учитывает.">
            <button
              type="button"
              className="sp-btn"
              onClick={() => void share("jarvis-self-test.json", file)}
            >
              Поделиться результатами
            </button>
          </Field>
        </>
      )}
    </Group>
  );
}

const groupsLine = (counts) =>
  Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([g, n]) => `${g} ${n}`)
    .join(", ");

/** What the word lists decided beside what the model made of each request. */
export function IntentLogGroup() {
  const [entries, setEntries] = useState(() => intentEntries());
  const s = intentSummary(entries);
  return (
    <Group title="Типизированные намерения (журналирование)">
      <div className="sp-field">
        <p className="sp-desc">
          В течение двух недель каждый запрос, который вы делаете здесь, записывает рядом то, что
          определили списки английских слов (насколько запрос сложен и какие инструменты предложить),
          и то, как его оценивала модель. Это не меняет ответы JARVIS. Данные остаются на этом телефоне;
          для каждого запроса сохраняются первые 80 символов.
        </p>
        {s.turns === 0 ? (
          <p className="sp-desc">Пока ничего не записано.</p>
        ) : (
          <ul className="sp-selftest">
            <li>
              Запросов: {s.turns}; модель оценила {s.labelled}.
            </li>
            <li>
              Класс отличался в {s.class_differs} случаях: слова оценили запрос как менее сложный в
              {" "}{s.words_lighter} случаях и как более сложный в {" "}{s.words_heavier} случаях по сравнению с моделью.
            </li>
            <li>
              В {s.missed_turns} случаях были нужны инструменты, которые слова не предложили
              {s.missed_turns ? ` (${groupsLine(s.missed_by_group)})` : ""}.
            </li>
            <li>
              В {s.unused_turns} случаях были предложены инструменты, которыми не воспользовались
              {s.unused_turns ? ` (${groupsLine(s.unused_by_group)})` : ""}.
            </li>
          </ul>
        )}
      </div>
      <Field>
        <button
          type="button"
          className="sp-btn"
          disabled={!entries.length}
          onClick={() => void share("jarvis-intent-log.json", { summary: s, entries })}
        >
          Поделиться журналом
        </button>{" "}
        <button
          type="button"
          className="sp-btn"
          disabled={!entries.length}
          onClick={() => {
            clearIntentLog();
            setEntries(intentEntries());
          }}
        >
          Очистить
        </button>
      </Field>
    </Group>
  );
}
