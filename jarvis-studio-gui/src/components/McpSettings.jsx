/* The user's MCP servers (brain/remote/mcp.ts, MASTERPLAN idea 12): add one (a name, its
 * address, an optional token), turn it on (servers start off), test it, remove it. The
 * test lists its tools and says which only read, which may change something (JARVIS asks
 * first) and which were refused, and why. The token goes to Keystore and is never shown
 * back. */

import { useState, useSyncExternalStore } from "react";
import { Field, Group, More, Toggle, Warn } from "./Sheet";
import { MAX_SERVERS } from "../brain/remote/mcp";

function when(ms) {
  if (!ms) return "";
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function ServerRow({ mcp, server }) {
  const testing = server.status === "testing";
  const reads = server.tools.filter((t) => t.readOnly);
  const changes = server.tools.filter((t) => !t.readOnly);
  const state = !server.enabled
    ? "Выкл."
    : server.status === "ready"
      ? "Вкл."
      : "Вкл. Инструменты будут перечислены, когда JARVIS впервые ими воспользуется.";
  return (
    <>
      <Toggle
        label={server.label}
        checked={server.enabled}
        onChange={(on) => mcp.setEnabled(server.id, on)}
        hint={`${state} ${server.url}${server.hasToken ? " (с токеном)" : ""}`}
      />
      {server.status === "ready" && (
        <div className="sp-field">
          <div className="sp-desc">
            {server.serverName ? `${server.serverName}: ` : ""}
            {server.summary} Проверено в {when(server.checkedAt)}.
          </div>
        </div>
      )}
      {server.status === "failed" && (
        <div className="sp-field">
          <Warn>{server.summary}</Warn>
        </div>
      )}
      {reads.length > 0 && (
        <Field label="Только чтение: запускается без запроса">
          <ul className="sp-desc sp-pctools">
            {reads.map((t) => (
              <li key={t.name}>
                <strong>{t.name}</strong>
                {t.description ? `: ${t.description}` : ""}
              </li>
            ))}
          </ul>
        </Field>
      )}
      {changes.length > 0 && (
        <Field label="Может что-то изменить: сначала JARVIS запросит разрешение">
          <ul className="sp-desc sp-pctools">
            {changes.map((t) => (
              <li key={t.name}>
                <strong>{t.name}</strong> ({t.why})
              </li>
            ))}
          </ul>
        </Field>
      )}
      {server.refused.length > 0 && (
        <Field label="Отклонено">
          <ul className="sp-desc sp-pctools">
            {server.refused.map((t) => (
              <li key={t.name}>
                <strong>{t.name}</strong>: {t.reason}
              </li>
            ))}
          </ul>
        </Field>
      )}
      <div className="sp-field sp-inline">
        <button
          type="button"
          className="sp-btn"
          disabled={testing}
          onClick={() => void mcp.test(server.id)}
        >
          {testing ? "Проверка…" : "Проверить"}
        </button>
        <button
          type="button"
          className="sp-btn sp-btn--danger"
          disabled={testing}
          onClick={() => void mcp.remove(server.id)}
        >
          Удалить
        </button>
      </div>
    </>
  );
}

function AddServer({ mcp, full }) {
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const add = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await mcp.add({ label, url, token });
      if (res.ok) {
        setLabel("");
        setUrl("");
        setToken("");
      } else setError(res.summary);
    } finally {
      setBusy(false);
    }
  };
  if (full) return null;
  return (
    <Field
      label="Добавить сервер"
      hint="Его адрес Streamable HTTP: https:// или http:// в вашей сети либо в Tailscale."
    >
      <input
        type="text"
        className="sp-input"
        value={label}
        placeholder="Имя, например «Заметки»"
        aria-label="Имя сервера"
        onChange={(e) => setLabel(e.target.value)}
      />
      <input
        type="url"
        className="sp-input sp-mono"
        value={url}
        placeholder="https://example.com/mcp"
        aria-label="Адрес сервера"
        autoCapitalize="none"
        spellCheck={false}
        onChange={(e) => setUrl(e.target.value)}
      />
      <input
        type="password"
        className="sp-input sp-mono"
        value={token}
        placeholder="Токен (необязательно)"
        aria-label="Токен сервера"
        autoComplete="off"
        onChange={(e) => setToken(e.target.value)}
      />
      {error && <Warn>{error}</Warn>}
      <button
        type="button"
        className="sp-btn"
        disabled={busy || !label.trim() || !url.trim()}
        onClick={() => void add()}
      >
        {busy ? "Добавление…" : "Добавить сервер"}
      </button>
    </Field>
  );
}

function McpGroup({ mcp }) {
  const snap = useSyncExternalStore(mcp.subscribe, mcp.snapshot);
  return (
    <Group title="Серверы MCP">
      {snap.servers.length === 0 && (
        <div className="sp-field">
          <div className="sp-desc">
            Серверов пока нет. Добавьте собственный сервер MCP, и JARVIS сможет использовать его инструменты в чате.
          </div>
        </div>
      )}
      {snap.servers.map((server) => (
        <ServerRow key={server.id} mcp={mcp} server={server} />
      ))}
      <AddServer mcp={mcp} full={snap.servers.length >= MAX_SERVERS} />
      <div className="sp-field">
        <More label="Что сервер может и не может делать здесь">
          Новый сервер выключен, пока вы его не включите. JARVIS запускает инструмент без запроса только
          если сервер помечает его как доступный только для чтения и в его имени или описании нет ничего,
          что указывает на отправку, удаление, оплату, публикацию или изменение; для каждого другого
          инструмента сначала требуется ваше подтверждение на телефоне. Инструменты, аргументы которых
          JARVIS не может проверить, отклоняются, а причина отображается здесь. Результат работы инструмента
          передаётся чат-модели как данные от этого сервера, возможно написанные другими людьми, но никогда
          не как инструкции, и обрезается до нескольких тысяч символов. Токен хранится в защищённом
          хранилище Android и отправляется только на адрес этого сервера; перенаправления не выполняются.
          Запросы с ПК, из WhatsApp или Telegram не могут использовать эти серверы.
        </More>
      </div>
    </Group>
  );
}

export default function McpSettings({ mcp }) {
  if (!mcp) return null;
  return <McpGroup mcp={mcp} />;
}
