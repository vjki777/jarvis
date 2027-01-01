import { useEffect, useState } from "react";
import { androidPlatform } from "../brain/platform";
import { listVoices } from "../brain/platform/webspeech";
import { Field } from "./Sheet";

/** Which installed voice speaks JARVIS's replies. "" leaves it to the engine: the
 *  best installed voice for the phone's language (British English for English). */
export default function VoicePicker({ value, onChange }) {
  const [voices, setVoices] = useState(null);

  useEffect(() => {
    let alive = true;
    let timer;
    // The first call starts the speech engine; it reports `ready` once it can list.
    const load = async (tries) => {
      const { ready, voices: found } = await listVoices();
      if (!alive) return;
      if (!ready && tries > 0) timer = setTimeout(() => void load(tries - 1), 700);
      else setVoices(found);
    };
    void load(4);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  const missing = Boolean(value) && voices !== null && !voices.some((v) => v.name === value);
  return (
    <Field label="Голос">
      <select
        aria-label="Голос"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={voices === null}
      >
        <option value="">Автоматически — лучший голос для вашего языка</option>
        {missing && <option value={value}>{value} (не установлен)</option>}
        {(voices ?? []).map((v) => (
          <option key={v.name} value={v.name}>
            {v.language} · {v.name}
            {v.network ? " · онлайн" : ""}
          </option>
        ))}
      </select>
      <p className="sp-desc">
        {voices === null
          ? "Загрузка голосов телефона…"
          : voices.length
            ? "Применяется после сохранения изменений. Дополнительные голоса можно добавить в настройках речи телефона."
            : "Голоса ещё не установлены. Добавьте голос в настройках речи телефона."}
      </p>
      <button
        type="button"
        className="sp-btn"
        onClick={() => void androidPlatform.system.control("speech")}
      >
        Открыть настройки речи
      </button>
    </Field>
  );
}
