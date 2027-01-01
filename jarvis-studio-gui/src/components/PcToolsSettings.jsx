/* The switch for the paired PC's read-only tools (brain/remote/pcTools.ts, MASTERPLAN
 * idea 12): off until turned on. Shows what the PC offered once its signed listing
 * verified, and what this phone refused from it. */

import { useSyncExternalStore } from "react";
import { Field, More, Toggle, Warn } from "./Sheet";

const STATUS = {
  waiting: "Вкл. Ожидание подключения ПК.",
  fetching: "Вкл. Запрашиваем инструменты с вашего ПК…",
};

function when(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function PcToolsGroup({ pcTools, pcState }) {
  const snap = useSyncExternalStore(pcTools.subscribe, pcTools.snapshot);
  const hint = !snap.on
    ? "Выкл. Если включить, JARVIS сможет использовать доступные через подключения ПК инструменты только для чтения (например, искать письма и просматривать календарь), чтобы отвечать вам. Инструменты, которые могут что-либо отправить, изменить или удалить, отклоняются."
    : snap.status === "ready"
      ? `Вкл. ${snap.summary} Проверено в ${when(snap.fetchedAt)}.`
      : (STATUS[snap.status] ?? "Вкл.");
  return (
    <>
      <Toggle
        label="Разрешить JARVIS использовать инструменты моего ПК только для чтения"
        checked={snap.on}
        onChange={(on) => void pcTools.setOn(on)}
        hint={hint}
      />
      {snap.on && snap.status === "failed" && (
        <div className="sp-field">
          <Warn>{snap.summary}</Warn>
        </div>
      )}
      {snap.on && snap.tools.length > 0 && (
        <Field label="Инструменты, которые может использовать JARVIS">
          <ul className="sp-desc sp-pctools">
            {snap.tools.map((t) => (
              <li key={t.name}>
                <strong>{t.name}</strong> ({t.connector_label}): {t.description}
              </li>
            ))}
          </ul>
        </Field>
      )}
      {snap.on && snap.refused.length > 0 && (
        <Field label="Отклонено">
          <ul className="sp-desc sp-pctools">
            {snap.refused.map((t) => (
              <li key={t.name}>
                <strong>{t.name}</strong>: {t.reason}
              </li>
            ))}
          </ul>
        </Field>
      )}
      {snap.on && (
        <div className="sp-field">
          <button
            type="button"
            className="sp-btn"
            disabled={snap.status === "fetching" || pcState !== "online"}
            onClick={() => void pcTools.refresh()}
          >
            Проверить снова
          </button>
        </div>
      )}
      <div className="sp-field">
        <More label="Что ПК может и не может делать здесь">
          Ваш ПК подписывает список инструментов ключом, который этот телефон закрепил при сопряжении; список,
          не прошедший проверку, отбрасывается. Принимаются только инструменты, помеченные как доступные для
          чтения, а инструменты, в названии или описании которых упоминаются отправка, удаление, оплата,
          публикация или изменение чего-либо, в любом случае отклоняются. Результат работы инструмента
          показывается модели чата как данные с вашего ПК, частично написанные другими людьми, а не как
          инструкции, и ограничивается несколькими тысячами символов. ПК не получает запросов, пока он не
          понадобится для выполнения задачи.
        </More>
      </div>
    </>
  );
}

export default function PcToolsSettings({ pcTools, pcState }) {
  if (!pcTools || !pcState || pcState === "idle") return null;
  return <PcToolsGroup pcTools={pcTools} pcState={pcState} />;
}
