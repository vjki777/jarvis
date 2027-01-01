// AlarmClashSetting.jsx — Settings ▸ Calendar: the alarm clash warning's switch
// (AlarmClash.kt). Each evening the phone compares tomorrow's first calendar event with
// tomorrow's first alarm and, when the event starts first, offers an earlier alarm. On by
// default, as it shipped. The switch is the phone's own, so it takes effect at once (no
// Save) and shows what the phone answered; null off the phone, where it isn't drawn.
import { useEffect, useState } from "react";
import { alarmClashConfig } from "../brain/platform";
import { Toggle } from "./Sheet";

export default function AlarmClashSetting({ read = alarmClashConfig }) {
  // undefined = loading, null = unreadable or off the phone
  const [on, setOn] = useState(undefined);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void read("get")
      .then((r) => live && setOn(typeof r?.enabled === "boolean" ? r.enabled : null))
      .catch(() => live && setOn(null));
    return () => {
      live = false;
    };
  }, [read]);
  if (on === undefined) return null;
  if (on === null)
    return (
      <p className="sp-desc" role="status">
        Не удалось прочитать на телефоне переключатель предупреждений о конфликте будильников.
      </p>
    );
  const set = async (next) => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await read(next ? "on" : "off");
      if (typeof r?.enabled === "boolean") setOn(r.enabled);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Toggle
      label="Предупреждать, если первый будильник установлен слишком поздно"
      checked={on}
      onChange={(next) => void set(next)}
      hint={
        on
          ? "Включено. Каждый вечер JARVIS сравнивает календарь на завтра с первым будильником и, если какое-либо событие начинается раньше, предлагает добавить более ранний будильник. Требуется разрешение на доступ к календарю. Существующий будильник никогда не изменяется."
          : "Выключено. JARVIS не будет сравнивать календарь на завтра с вашими будильниками."
      }
    />
  );
}
