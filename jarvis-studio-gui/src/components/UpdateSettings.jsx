import { ActionRow, Field, Toggle } from "./Sheet";

export default function UpdateSettings({ updater, onCloseSettings }) {
  const { state, busy, act, open, check } = updater;
  return <>
    <Field label={`JARVIS ${state.currentVersion || "…"}`} hint={state.currentCode ? `Сборка ${state.currentCode}` : undefined} />
    <ActionRow icon="refresh" title="Проверить сейчас" disabled={busy} desc={state.checkedAt ? `Последняя проверка: ${new Date(state.checkedAt).toLocaleString()}` : "Проверить GitHub на наличие новой версии"} onClick={() => { onCloseSettings(); void check(); }} />
    {state.release && <ActionRow icon="download" title={`Доступна версия JARVIS ${state.release.versionName}`} desc={state.phase === "ready" ? "Загружено и готово к установке" : "Просмотреть возможности и обновить"} onClick={() => { onCloseSettings(); open(); }} />}
    <Toggle label="Проверять обновления автоматически" checked={state.automatic !== false} onChange={(automatic) => void act("preferences", { automatic })} hint="Проверять при открытии JARVIS и периодически в фоновом режиме." />
    <Toggle label="Автоматически загружать по Wi-Fi" checked={state.autoDownload === true} onChange={(autoDownload) => void act("preferences", { autoDownload })} hint="Загружать обновления по Wi-Fi. Установка всегда требует вашего подтверждения." />
    {state.error && <Field label="Статус обновления" hint={state.error} />}
  </>;
}
