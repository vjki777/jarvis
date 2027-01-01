/// <reference types="vite/client" />
/**
 * Built-in knowledge: electronics, radio, audio/video streams.
 * The full notes ship inside the app (no web search for fundamentals);
 * only a short excerpt on the asked topic enters the prompt, because the
 * local brain's context is 4096 tokens and must not be flooded.
 */
import elektronika from "./elektronika.md?raw";
import radiosvyaz from "./radiosvyaz.md?raw";
import audioVideo from "./audio-video-potoki.md?raw";

const TOPICS: { words: RegExp; title: string; text: string }[] = [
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
];

/** Prompt excerpt for the topics the question touches, "" when none. */
export function knowledgePromptHint(question: string): string {
  const hit = TOPICS.filter((t) => t.words.test(question));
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
