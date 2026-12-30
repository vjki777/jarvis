// Russian interface layer (MASTER LAB fork): translates visible UI strings of the
// home screen, settings and buttons. Chat content is never touched: only exact
// whole-string matches of known interface labels are replaced.
const RU = {
  "Good morning": "Доброе утро",
  "Good afternoon": "Добрый день",
  "Good evening": "Добрый вечер",
  "Ask JARVIS": "Спроси Jarvis",
  "Message JARVIS": "Напиши Jarvis",
  Settings: "Настройки",
  "Save changes": "Сохранить",
  Cancel: "Отмена",
  Save: "Сохранить",
  Close: "Закрыть",
  Back: "Назад",
  Check: "Проверить",
  Allow: "Разрешить",
  "Add a key": "Добавить ключ",
  "App control is off": "Управление приложениями выключено",
  "No AI provider is set up": "Мозг не подключён",
  "Check everything else too": "Проверить всё остальное",
  "Movie night": "Кино-вечер",
  Bedtime: "Перед сном",
  Voice: "Голос",
  "API Keys": "Ключи мозга",
  "Chat and voice": "Чат и голос",
  "CHAT AND VOICE": "ЧАТ И ГОЛОС",
  "Not set": "Не задан",
  Connected: "Подключён",
  Remove: "Убрать",
  "Languages I speak": "Язык речи",
  English: "Английский",
  "English and Hindi": "Английский и хинди",
  Auto: "Авто",
  "About you": "О тебе",
  Memory: "Память",
  Tasks: "Задачи",
  Routines: "Рутины",
  Reminders: "Напоминания",
  Diagnostics: "Диагностика",
  "New chat": "Новый чат",
  "Recent chats": "Недавние чаты",
  Send: "Отправить",
  Stop: "Стоп",
  Listening: "Слушаю",
  Thinking: "Думаю",
  Speaking: "Говорю",
  "Explore without an AI key": "Посмотреть без ключа мозга",
  "Set up an AI provider": "Подключить мозг",
  "Wake word": "Слово пробуждения",
  "Hands-free with earbuds": "Без рук, в наушниках",
  "Check my setup": "Проверить настройку",
  Appearance: "Внешний вид",
  Notifications: "Уведомления",
  Calendar: "Календарь",
  Devices: "Устройства",
  Privacy: "Приватность",
  "AI provider": "Провайдер мозга",
  "Chat model": "Модель чата",
  "Wake word sensitivity": "Чувствительность пробуждения",
  "Choose skill file": "Выбрать файл навыка",
  "Tools used": "Сделано",
  "Open chat": "Открыть чат",
  "Ask, or say it": "Спроси или скажи",
  "EXTRA FREE PROVIDERS": "ЗАПАСНЫЕ БЕСПЛАТНЫЕ МОЗГИ",
  "WEB SEARCH BACKUP": "ЗАПАСНОЙ ПОИСК",
  "Paste your key": "Вставь ключ сюда",
  "Get a free key": "Взять бесплатный ключ",
  "Add a key to continue": "Добавь ключ, чтобы продолжить",
  "Open permissions": "Открыть разрешения",
  "Routing & Quota": "Маршруты и лимиты",
};

function translateNode(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const t = node.nodeValue.trim();
    if (RU[t]) node.nodeValue = node.nodeValue.replace(t, RU[t]);
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  for (const attr of ["placeholder", "aria-label", "title"]) {
    const v = node.getAttribute?.(attr);
    if (v && RU[v.trim()]) node.setAttribute(attr, RU[v.trim()]);
  }
  node.childNodes?.forEach(translateNode);
}

export function installRussianUi() {
  const run = () => translateNode(document.body);
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) m.addedNodes.forEach(translateNode);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  run();
}
