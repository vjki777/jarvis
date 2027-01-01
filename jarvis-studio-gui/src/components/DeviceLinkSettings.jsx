/* The switch for phone and PC as one (brain/remote/deviceLink.ts, MASTERPLAN idea 12,
 * devices-v1): off until turned on. Beside "Let JARVIS use my PC's read-only tools". While
 * off, nothing moves between the phone and the PC in either direction; the PC's presence
 * still shows. */

import { useSyncExternalStore } from "react";
import { Field, More, Toggle } from "./Sheet";

function DeviceLinkGroup({ deviceLink }) {
  const snap = useSyncExternalStore(deviceLink.subscribe, deviceLink.snapshot);
  const hint = snap.on
    ? "Включено. Попросите JARVIS продолжить что-то на вашем ПК, отправить туда файл или принести сюда один из недавно использованных на нём файлов. Каждый раз JARVIS сначала спрашивает вас на этом телефоне. То, что отправляет ПК, появляется в виде уведомления, на которое можно нажать; файлы сохраняются в Download/JARVIS."
    : "Выключено. После включения ссылки, текст и файлы смогут передаваться между этим телефоном и вашим ПК только после вашего подтверждения на телефоне. Приложения, установщики и скрипты не передаются.";
  return (
    <>
      <Toggle
        label="Разрешить телефону и ПК работать вместе"
        checked={snap.on}
        onChange={(on) => void deviceLink.setOn(on)}
        hint={hint}
      />
      {snap.pc && (
        <Field label="Ваш ПК">
          <span className="sp-desc">
            {snap.pc.name ? `“${snap.pc.name}”: ` : ""}
            {snap.pc.words}
          </span>
        </Field>
      )}
      {snap.busy && (
        <div className="sp-field">
          <span className="sp-desc">{snap.busy}…</span>
        </div>
      )}
      <div className="sp-field">
        <More label="Что передаётся и как">
          Всё передаётся по сопряжённому каналу с двусторонней проверкой подписи. Ссылка, которую
          передаёт ПК, никогда не открывается автоматически: она ждёт в виде уведомления, пока вы
          не нажмёте на него. Файлы передаются по идентификатору, созданному отправителем, а не по
          пути к папке; их размер не может превышать 50 МБ, и перед сохранением они проверяются по
          SHA-256. Приложения, установщики, скрипты и образы дисков в любом направлении отклоняются.
          После выключения эта функция сразу прекращает все передачи.
        </More>
      </div>
    </>
  );
}

export default function DeviceLinkSettings({ deviceLink, pcState }) {
  if (!deviceLink || !pcState || pcState === "idle") return null;
  return <DeviceLinkGroup deviceLink={deviceLink} />;
}
