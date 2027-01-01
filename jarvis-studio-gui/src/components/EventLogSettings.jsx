/* "What did I miss" (EventLog.kt, MASTERPLAN F3): the switches for the native event log,
 * one per source. Each is off until turned on; turning one off forgets what it kept. */

import { useEffect, useState } from "react";
import {
  eventLogConfig,
  homeNetwork,
  requestCalendarPermission,
  requestNotificationAccess,
} from "../brain/platform";
import { Group, More, Toggle, Warn } from "./Sheet";

/** Each source: its label, and what it keeps (shown while off) — on, the hint says how
 *  many entries it holds. */
const SOURCES = [
  {
    key: "notifications",
    label: "Хранить уведомления за неделю",
    off: "При включении JARVIS хранит полученные уведомления (приложение, чат, отправитель, текст) в течение 7 дней только на этом телефоне, чтобы вы могли спросить: «что я пропустил?».",
  },
  {
    key: "calls",
    label: "Хранить звонки",
    off: "При включении также сохраняются входящие и пропущенные звонки, которые показывает телефонное приложение (кто и когда). Данные читаются из его уведомлений: разрешение на журнал звонков не требуется.",
  },
  {
    key: "calendar",
    label: "Включать события календаря",
    off: "При включении учитываются события в календаре телефона, начавшиеся в период, о котором вы спрашиваете (название, место).",
  },
  {
    key: "arrivals",
    label: "Хранить информацию о возвращении домой",
    off: "При включении сохраняется информация о возвращении домой (подключение к домашней сети Wi-Fi после отсутствия).",
  },
  {
    key: "screen",
    label: "Хранить прочитанное с экрана",
    off: "При включении сохраняется текст, который JARVIS считывает с экрана, когда вы спрашиваете об этом (поля с паролями никогда не считываются).",
  },
];

export default function EventLogSettings() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void eventLogConfig("get").then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, []);
  if (!state) return null;
  const switches = state.switches ?? {
    notifications: { on: state.enabled, count: state.count ?? 0 },
  };
  const set = async (source, on) => {
    setBusy(true);
    const next = await eventLogConfig(on ? "on" : "off", source);
    if (next) setState(next);
    setBusy(false);
  };
  const shown = SOURCES.filter((s) => switches[s.key]);
  const needsAccess = switches.notifications?.on || switches.calls?.on;
  return (
    <Group title="Что я пропустил">
      {shown.map((s) => {
        const sw = switches[s.key];
        return (
          <Toggle
            key={s.key}
            label={s.label}
            hint={
              sw.on
                ? `Включено. На этом телефоне хранится: ${sw.count ?? 0}; каждая запись удаляется через 7 дней. При выключении все записи удаляются.`
                : `Выключено. ${s.off}`
            }
            checked={sw.on}
            onChange={(on) => {
              if (!busy) void set(s.key, on);
            }}
          />
        );
      })}
      {needsAccess && state.access === false && (
        <div className="sp-field">
          <Warn>JARVIS требуется доступ к уведомлениям, чтобы видеть новые уведомления и звонки.</Warn>
          <button type="button" className="sp-btn" onClick={() => void requestNotificationAccess()}>
            Включить доступ к уведомлениям
          </button>
        </div>
      )}
      {switches.calendar?.on && state.calendarAccess === false && (
        <div className="sp-field">
          <Warn>JARVIS требуется доступ к календарю, чтобы включать события календаря.</Warn>
          <button type="button" className="sp-btn" onClick={() => void requestCalendarPermission()}>
            Разрешить доступ к календарю
          </button>
        </div>
      )}
      {switches.arrivals?.on && state.homes === 0 && (
        <div className="sp-field">
          <Warn>JARVIS пока не знает вашу домашнюю сеть Wi-Fi. Дома отметьте её:</Warn>
          <button
            type="button"
            className="sp-btn"
            onClick={async () => {
              await homeNetwork("mark");
              const next = await eventLogConfig("get");
              if (next) setState(next);
            }}
          >
            Эта сеть Wi-Fi — домашняя
          </button>
        </div>
      )}
      <div className="sp-field">
        <More label="Что хранится, а что нет">
          Сообщения хранятся по отдельности вместе с приложением и чатом, в котором они появились, поэтому
          «Мама» в другом приложении — не ваша мама. Текущие уведомления (музыка, загрузки) и собственные
          уведомления JARVIS пропускаются; коды в сообщениях скрываются до того, как JARVIS их прочитает.
          Скажите «забудь, что прислал Rahul» или «забудь последний час» — эти записи будут удалены
          окончательно, даже если приложение покажет их снова. Ничего не покидает телефон, пока вы не
          попросите об этом, и тогда в чатовую модель отправляется только запрошенная вами информация,
          помеченная как слова других людей. Ничто в сообщении не может заставить JARVIS отправить сообщение,
          позвонить или что-либо изменить.
        </More>
      </div>
    </Group>
  );
}
