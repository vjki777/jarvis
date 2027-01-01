import { useEffect, useRef, useState } from "react";
import Sheet from "./Sheet";
import Icon from "./Icon";
import TopBarEditor from "./TopBarEditor";
import { cleanTopBar } from "../brain/mobile/topBarConfig";
import "./quick-start.css";

const GUIDE = [
  { label: "Разговор", icon: "mic", detail: "Нажмите на микрофон или сферу, чтобы говорить. Если хотите, вводите текст в поле сообщения." },
  { label: "Чат", icon: "chat", detail: "Открывайте свои разговоры, просматривайте ответы или начинайте новый чат." },
  { label: "Память", icon: "memory", detail: "Просматривайте то, что запомнил JARVIS. Здесь можно добавлять и удалять сохранённые факты." },
  { label: "Навыки", icon: "skills", detail: "Выберите специалиста или откройте такие возможности, как чтение и пошаговые инструкции." },
  { label: "Идеи", icon: "caps", detail: "Узнайте, о чём можно спросить, и попробуйте пример запроса." },
  { label: "Быстрые действия", icon: "layout", detail: "Верхняя панель — ваша. Далее выберите элементы управления, которые хотите держать под рукой." },
];

export default function QuickStart({ preferences, onFinish }) {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState(() => cleanTopBar(preferences));
  const body = useRef(null);
  const heading = useRef(null);

  useEffect(() => {
    const panel = body.current?.closest("[role='dialog']");
    if (!panel) return undefined;
    const previous = document.activeElement;
    body.current.scrollTop = 0;
    heading.current?.focus();
    const trapFocus = (event) => {
      if (event.key !== "Tab") return;
      const controls = [...panel.querySelectorAll("button:not(:disabled), input:not(:disabled)")];
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === heading.current)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    panel.addEventListener("keydown", trapFocus);
    return () => {
      panel.removeEventListener("keydown", trapFocus);
      if (previous?.isConnected) previous.focus();
    };
  }, [step]);

  const skip = () => onFinish(cleanTopBar(preferences));
  return (
    <Sheet
      open
      title="Добро пожаловать в JARVIS"
      onClose={skip}
      onBack={step ? () => setStep(0) : undefined}
      backLabel="Введение"
      className="quick-start"
      bodyRef={body}
      footer={
        <div className="quick-start__footer">
          <button type="button" className="btn btn--ghost" onClick={skip}>Пропустить пока</button>
          <button type="button" className="btn btn--primary" onClick={step ? () => onFinish(draft) : () => setStep(1)}>
            {step ? "Использовать эти быстрые действия" : "Выбрать быстрые действия"}
            <Icon name="chevronRight" size={17} />
          </button>
        </div>
      }
    >
      <div className="quick-start__progress" aria-label={`Шаг ${step + 1} из 2`}>
        <span className={step === 0 ? "is-current" : ""} />
        <span className={step === 1 ? "is-current" : ""} />
        <small>{step + 1} из 2</small>
      </div>
      <h1 className="quick-start__title" ref={heading} tabIndex={-1}>
        {step ? "Ваша панель. Ваши быстрые действия." : "Освойтесь в JARVIS."}
      </h1>
      {step ? (
        <TopBarEditor value={draft} onChange={setDraft} showHeading={false} />
      ) : (
        <>
          <p className="quick-start__lede">Короткое знакомство — и вы почувствуете себя как дома.</p>
          <ol className="quick-start__guide">
            {GUIDE.map(({ label, icon, detail }) => (
              <li key={label}>
                <span className="quick-start__icon"><Icon name={icon} size={22} /></span>
                <div><h2>{label}</h2><p>{detail}</p></div>
              </li>
            ))}
          </ol>
        </>
      )}
    </Sheet>
  );
}
