/* Settings ▸ About you: what JARVIS should know about the user, and how it should come
 * across (memory/profile.ts). Saved on its own button, not the sheet's "Save changes":
 * it isn't part of the config, and it takes effect from the next message. */

import { useState } from "react";
import { Field, Group, More } from "./Sheet";
import {
  ABOUT_MAX,
  PERSONALITY_MAX,
  PERSONALITY_PRESETS,
  loadProfile,
  saveProfile,
} from "../brain/memory/profile";

function Count({ text, max }) {
  const over = text.length > max;
  return (
    <span className={`ay-count${over ? " is-over" : ""}`} aria-live="polite">
      {text.length} / {max}
    </span>
  );
}

export default function AboutYou() {
  const [saved, setSaved] = useState(loadProfile);
  const [about, setAbout] = useState(saved.about);
  const [personality, setPersonality] = useState(saved.personality);
  const [status, setStatus] = useState("");
  const dirty = about !== saved.about || personality !== saved.personality;

  const save = () => {
    const res = saveProfile({ about, personality });
    setStatus(res.summary);
    if (res.ok) {
      setSaved(res.profile);
      setAbout(res.profile.about);
      setPersonality(res.profile.personality);
    }
  };

  return (
    <>
      <Group title="О вас">
        <Field
          label="Что JARVIS должен знать о вас"
          hint="Ваше имя, где вы живёте и работаете, семья, что вам важно и как вы предпочитаете, чтобы всё было сделано. Это контекст для каждого ответа: он никогда не показывается другим людям и не используется, когда JARVIS отвечает на сообщение WhatsApp другого человека."
        >
          <textarea
            className="sp-input ay-text"
            rows={6}
            value={about}
            placeholder="Я Аша. Я живу в Пуне и работаю медсестрой по сменному графику. Я вегетарианка. Мою сестру зовут Прия."
            onChange={(e) => setAbout(e.target.value)}
          />
          <Count text={about} max={ABOUT_MAX} />
        </Field>
      </Group>
      <Group title="Характер">
        <Field
          label="Как должен вести себя JARVIS"
          hint="Тон, манера общения и то, как к вам обращаться. Это влияет на то, как JARVIS говорит, но не на то, что он может делать: если что-то не получилось, он всё равно прямо сообщит вам об этом."
        >
          <div className="ay-presets" role="group" aria-label="Начать с">
            {PERSONALITY_PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                className={`ay-preset${personality === p.text ? " is-on" : ""}`}
                onClick={() => setPersonality(p.text)}
              >
                {p.name}
              </button>
            ))}
          </div>
          <textarea
            className="sp-input ay-text"
            rows={4}
            value={personality}
            placeholder="Оставьте пустым, чтобы использовать собственную манеру JARVIS: спокойную, точную и слегка остроумную."
            onChange={(e) => setPersonality(e.target.value)}
          />
          <Count text={personality} max={PERSONALITY_MAX} />
        </Field>
        <div className="sp-field ay-actions">
          <span className="sp-desc" aria-live="polite">
            {dirty ? "Ещё не сохранено." : status}
          </span>
          <button
            type="button"
            className={`sp-btn${dirty ? " sp-btn--primary" : ""}`}
            disabled={!dirty}
            onClick={save}
          >
            Сохранить
          </button>
        </div>
        <div className="sp-field">
          <More label="Куда это попадает">
            Оба значения хранятся на этом телефоне вместе с остальными воспоминаниями JARVIS и
            отправляются в модель ИИ с каждым запросом — так же, как факты, которые запоминает JARVIS.
            Очистите оба поля и сохраните изменения, чтобы удалить их.
          </More>
        </div>
      </Group>
    </>
  );
}
