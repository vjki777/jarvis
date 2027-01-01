/// <reference types="vite/client" />
/**
 * Built-in knowledge: programming, modelling/simulations, business models,
 * systems/security principles, electronics, radio, audio/video streams,
 * maths/physics, mechanics/auto, construction/repair, home electrics,
 * business/sales.
 * The full notes ship inside the app (no web search for fundamentals);
 * only a short excerpt on the asked topic enters the prompt, because the
 * local brain's context is 4096 tokens and must not be flooded.
 */
import elektronika from "./elektronika.md?raw";
import radiosvyaz from "./radiosvyaz.md?raw";
import audioVideo from "./audio-video-potoki.md?raw";
import matematikaFizika from "./matematika-fizika.md?raw";
import mehanikaAvto from "./mehanika-avto.md?raw";
import stroitelstvoRemont from "./stroitelstvo-remont.md?raw";
import elektrikaDoma from "./elektrika-doma.md?raw";
import biznesProdazhi from "./biznes-prodazhi.md?raw";
import programmirovanie from "./programmirovanie.md?raw";
import modelirovanie from "./modelirovanie.md?raw";
import biznesModeli from "./biznes-modeli.md?raw";
import sistemyBezopasnost from "./sistemy-bezopasnost.md?raw";

const TOPICS: { words: RegExp; title: string; text: string }[] = [
  {
    words:
      /программирован|python|javascript|typescript|алгоритм|база данных|sql\b|git\b|скрипт|фронтенд|бэкенд|функци[яюи] в коде|ошибка в программе|написать код|код на/i,
    title: "Программирование",
    text: programmirovanie,
  },
  {
    words:
      /моделирован|симуляц|монте-карло|сценари[йя] развития|обратная связь в систем|анализ чувствительности|агентная модель|модель системы|смоделировать/i,
    title: "Моделирование и симуляции",
    text: modelirovanie,
  },
  {
    words:
      /бизнес-модел|подписк|маркетплейс|франшиз|монетизац|freemium|фримиум|\bltv\b|\bcac\b|churn|отток клиент|юнит-экономик|модель заработка/i,
    title: "Бизнес-модели",
    text: biznesModeli,
  },
  {
    words:
      /безопасност|сигнализац|датчик движени|контроль доступа|модель угроз|уязвимост|шифрован|аутентификац|видеонаблюдени|охранн|периметр|фишинг/i,
    title: "Системы и безопасность",
    text: sistemyBezopasnost,
  },
  {
    words:
      /электрик|розетк|выключател|дифавтомат|узо\b|щиток|электрощит|проводк|заземлени|люстр|230\s*в|трёхфаз|трехфаз/i,
    title: "Электрика дома",
    text: elektrikaDoma,
  },
  {
    words:
      /электроник|схем|резистор|конденсатор|транзистор|mosfet|диод|пайк|паяль|плат|esp32|arduino|напряжени|ток|ом\b|мультиметр|осциллограф|стабилизатор|питани|i2c|spi|uart|pwm|шим|ацп/i,
    title: "Электроника",
    text: elektronika,
  },
  {
    words:
      /радио|частот|антенн|flipper|флиппер|cc1101|433|868|nfc|rfid|lora|sdr|модуляц|передатчик|приёмник|приемник|пульт|диапазон|длина волны|ксв|wi-?fi|bluetooth/i,
    title: "Радиосвязь",
    text: radiosvyaz,
  },
  {
    words:
      /видео|аудио|поток|стрим|кодек|h\.?264|h\.?265|ffmpeg|rtsp|hls|webrtc|битрейт|камер|звук|mp4|mkv/i,
    title: "Аудио/видео потоки",
    text: audioVideo,
  },
  {
    words:
      /математик|уравнени|процент|геометр|площад|объём|объем|физик|скорост|ускорени|энерги|треугольник|пифагор|логарифм|вероятност|давлени|трени|момент силы|кинетическ|потенциальн/i,
    title: "Математика и физика",
    text: matematikaFizika,
  },
  {
    words:
      /автомобил|двигател|мотор|коробк[аи] передач|сцеплени|тормоз|шин[ауы]|подвеск|амортизатор|сварк|подшипник|дизел|бензин|грм|шрус|развал|схождени|генератор|стартер|компресси/i,
    title: "Механика и авто",
    text: mehanikaAvto,
  },
  {
    words:
      /строительств|ремонт|бетон|кирпич|штукатурк|гипсокартон|плитк|стяжк|кровл|крыш|сантехник|смесител|унитаз|ламинат|обои|фундамент|террас|кладк|арматур/i,
    title: "Строительство и ремонт",
    text: stroitelstvoRemont,
  },
  {
    words:
      /бизнес|продаж|клиент|скидк|марж|прибыл|выручк|переговор|договор|предоплат|маркетинг|реклам|конверси|средний чек|юнит/i,
    title: "Бизнес и продажи",
    text: biznesProdazhi,
  },
];

/** Prompt excerpt for the topics the question touches, "" when none. */
export function knowledgePromptHint(question: string): string {
  // At most two topics: twelve excerpts would flood the local brain's context.
  const hit = TOPICS.filter((t) => t.words.test(question)).slice(0, 2);
  if (!hit.length) return "";
  const parts = hit.map((t) => `### ${t.title}\n${excerpt(t.text, question)}`);
  return (
    "BUILT-IN KNOWLEDGE (answer from this, do not search the web for fundamentals)\n" +
    parts.join("\n\n")
  );
}

/** Sections whose heading or body matches a question word, capped for context. */
function excerpt(text: string, question: string): string {
  const words = question
    .toLowerCase()
    .split(/[^a-zа-яё0-9.]+/i)
    .filter((w) => w.length >= 4);
  const sections = text.split(/\n(?=## )/);
  const scored = sections
    .map((s) => ({
      s,
      score: words.reduce((n, w) => n + (s.toLowerCase().includes(w) ? 1 : 0), 0),
    }))
    .sort((a, b) => b.score - a.score);
  const picked = scored.filter((x) => x.score > 0).slice(0, 3);
  const body = (picked.length ? picked : scored.slice(0, 2)).map((x) => x.s).join("\n");
  return body.length > 3500 ? body.slice(0, 3500) + "\n…" : body;
}
