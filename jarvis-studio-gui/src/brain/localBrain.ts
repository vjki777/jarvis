/**
 * Local brain: llama.cpp + Qwen3-1.7B Q4 on the phone (native Rust command).
 *
 * Hybrid rule: plain chat turns try this first — no keys, no quota, works
 * offline — and the cloud ladder is the backup. Tool turns stay cloud-first;
 * ask.ts only falls back here when every cloud route is exhausted, and even
 * then the reply is plain text, never a tool call: a 1.7B model does not get
 * to drive the phone.
 *
 * The model file (~1.28 GB) is not in the APK; the owner downloads it once
 * from Settings. Until then every call here quietly returns null.
 */

import { invoke } from "@tauri-apps/api/core";
import type { ChatMessage } from "./types";
import type { LLMReply } from "./providers";

export type LocalModelId = "qwen3-1.7b" | "qwen3-4b" | "qwen3-8b";

export interface LocalModelOption {
  id: LocalModelId;
  title: string;
  sizeGb: string;
  note: string;
  /** Rough prompt budget in chars for this model's context. */
  charBudget: number;
}

/** 12 GB RAM ladder. Qwen3 has no 7B: 1.7B light, 4B strong (recommended,
 *  2.50 GB file, ~4.5 GiB RAM at 8k context), 8B max (5.03 GB file,
 *  ~6.8 GiB at 8k so it runs at 4k; slower, heats the phone). */
export const LOCAL_MODELS: LocalModelOption[] = [
  { id: "qwen3-1.7b", title: "Лёгкий 1.7B", sizeGb: "1,3 ГБ", note: "быстрый, слабее", charBudget: 9000 },
  { id: "qwen3-4b", title: "Сильный 4B", sizeGb: "2,5 ГБ", note: "рекомендую для 12 ГБ", charBudget: 18000 },
  { id: "qwen3-8b", title: "Максимум 8B", sizeGb: "5,0 ГБ", note: "умнее, медленнее, греет", charBudget: 9000 },
];

const MODEL_KEY = "jarvis.localModel";
export function selectedLocalModel(): LocalModelId {
  try {
    const v = localStorage.getItem(MODEL_KEY);
    if (v === "qwen3-4b" || v === "qwen3-8b" || v === "qwen3-1.7b") return v;
  } catch { /* storage unavailable: default below */ }
  return "qwen3-1.7b"; // default unchanged: existing installs keep working
}
export function selectLocalModel(id: LocalModelId) {
  try { localStorage.setItem(MODEL_KEY, id); } catch { /* ignore */ }
  cached = null;
}

export interface LocalBrainStatus {
  available: boolean;
  modelId: string;
  modelPresent: boolean;
  modelBytes: number;
  downloading: boolean;
  downloadDone: number;
  downloadTotal: number;
  models: { id: string; present: boolean; bytes: number }[];
}

let cached: { at: number; status: LocalBrainStatus } | null = null;

export async function localBrainStatus(force = false): Promise<LocalBrainStatus | null> {
  if (!force && cached && Date.now() - cached.at < 30_000) return cached.status;
  try {
    const status = await invoke<LocalBrainStatus>("local_brain_status", { model: selectedLocalModel() });
    cached = { at: Date.now(), status };
    return status;
  } catch {
    return null; // desktop / older APK: no local brain, cloud only
  }
}

export async function downloadLocalModel(id: LocalModelId = selectedLocalModel()): Promise<LocalBrainStatus> {
  selectLocalModel(id);
  const status = await invoke<LocalBrainStatus>("local_brain_download", { model: id });
  cached = { at: Date.now(), status };
  return status;
}

/** Trim the convo to what a 4096-token local context can hold: system + tail. */
function localMessages(convo: ChatMessage[], charBudget = 9000): { role: string; content: string }[] {
  const plain = convo
    .filter((m) => m.content && !m.images?.length && !m.docs?.length)
    .map((m) => ({
      role: m.role === "tool" ? "user" : m.role,
      content: m.role === "tool" ? `Результат инструмента: ${m.content}` : m.content,
    }));
  const system = plain.filter((m) => m.role === "system").slice(0, 1);
  const rest = plain.filter((m) => m.role !== "system");
  let budget = charBudget; // chars, roughly budget/3 tokens of Russian/English mix
  const tail: typeof rest = [];
  for (let i = rest.length - 1; i >= 0 && budget > 0; i--) {
    const m = rest[i];
    if (m.content.length > budget && tail.length) break;
    tail.unshift({ ...m, content: m.content.slice(-budget) });
    budget -= m.content.length;
  }
  const sys = system.length
    ? [{ role: "system", content: `${system[0].content.slice(0, 2500)}\n/no_think` }]
    : [{ role: "system", content: "Ты Jarvis, личный агент босса. Отвечай только по-русски, коротко, важное первым, называй его босс. /no_think" }];
  return [...sys, ...tail];
}

export async function localChat(convo: ChatMessage[]): Promise<LLMReply | null> {
  const status = await localBrainStatus();
  if (!status?.available || !status.modelPresent) return null;
  try {
    const id = selectedLocalModel();
    const opt = LOCAL_MODELS.find((m) => m.id === id) ?? LOCAL_MODELS[0];
    const text = await invoke<string>("local_brain_chat", {
      messages: localMessages(convo, opt.charBudget),
      maxTokens: 512,
      model: id,
    });
    const clean = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (!clean) return null;
    return { text: clean, toolCalls: [] };
  } catch (err) {
    console.warn("[local-brain]", err);
    return null;
  }
}
