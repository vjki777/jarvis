import { useState } from "react";

/* First-run setup. Shown whenever the backend reports `needs_setup` (no API key
   yet, or no storage location chosen). Collects at least one API key and a
   storage folder, then hands them to the backend via the same set_config path
   the Settings panel uses. Keys are stored in app data — never in committed
   source. */
export default function Onboarding({ sysInfo, onSave, onExplore }) {
  const defaultStorage = sysInfo.storage_dir || "";
  const [groqKey, setGroqKey] = useState("");
  const [geminiKey, setGeminiKey] = useState("");
  const [storageDir, setStorageDir] = useState(defaultStorage);
  const [touched, setTouched] = useState(false);

  const hasAnyKey =
    groqKey.trim() || geminiKey.trim() || sysInfo.has_groq_key || sysInfo.has_gemini_key;
  const hasStorage = storageDir.trim().length > 0;
  const canFinish = hasAnyKey && hasStorage;

  const finish = () => {
    setTouched(true);
    if (!canFinish) return;
    const cfg = { storage_dir: storageDir.trim() };
    if (groqKey.trim()) cfg.groq_api_key = groqKey.trim();
    if (geminiKey.trim()) cfg.gemini_api_key = geminiKey.trim();
    onSave(cfg);
  };

  return (
    <div className="onboard-overlay">
      <div className="onboard-panel" role="dialog" aria-label="Добро пожаловать в JARVIS">
        <div className="onboard-hd">
          <span className="onboard-kicker">ПЕРВОНАЧАЛЬНАЯ НАСТРОЙКА</span>
          <h2>Добро пожаловать в J.A.R.V.I.S</h2>
          <p className="onboard-sub">
            Подключите провайдера ИИ и выберите, где JARVIS будет хранить создаваемые
            файлы. Позже всё это можно изменить в настройках.
          </p>
        </div>

        <div className="onboard-sec">
          <label>
            Ключи API Groq {sysInfo.has_groq_key && <span className="onboard-ok">✓ настроено</span>}
          </label>
          <textarea
            className="onboard-keys"
            rows={2}
            value={groqKey}
            onChange={(e) => setGroqKey(e.target.value)}
            placeholder="gsk_…  (groq.com/keys)"
          />
        </div>

        <div className="onboard-sec">
          <label>
            Ключи API Gemini {sysInfo.has_gemini_key && <span className="onboard-ok">✓ настроено</span>}
          </label>
          <textarea
            className="onboard-keys"
            rows={2}
            value={geminiKey}
            onChange={(e) => setGeminiKey(e.target.value)}
            placeholder="AIza…  (aistudio.google.com/apikey)"
          />
          <span className="onboard-hint">
            Ограничения бесплатного тарифа учитываются для каждого ключа отдельно. Вставьте
            столько ключей, сколько у вас есть, по одному в строке — я буду переключаться
            между ними вместо остановки при достижении лимита запросов.
          </span>
        </div>

        <div className="onboard-sec">
          <label htmlFor="onboard-storage">Папка для хранения</label>
          <input
            type="text"
            value={storageDir}
            onChange={(e) => setStorageDir(e.target.value)}
            placeholder="C:\Users\you\Jarvis"
          />
          <span className="onboard-hint">
            Если папки нет, она будет создана вместе с подпапками images / recordings / documents.
          </span>
        </div>

        {touched && !canFinish && (
          <div className="onboard-warn">
            {!hasAnyKey
              ? "Добавьте хотя бы один ключ API, чтобы продолжить."
              : "Выберите папку для хранения, чтобы продолжить."}
          </div>
        )}

        <button type="button" className="onboard-go" onClick={onExplore}>Продолжить без ключа ИИ</button>
        <p className="onboard-hint">Читайте текст, выполняйте инструкции и практикуйте жесты прямо сейчас. Подключить ИИ можно позже в настройках.</p>
        <button className="onboard-go" disabled={!canFinish} onClick={finish}>
          Запустить JARVIS →
        </button>
      </div>
    </div>
  );
}
