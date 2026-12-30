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

export interface LocalBrainStatus {
  available: boolean;
  modelPresent: boolean;
  modelBytes: number;
  downloading: boolean;
  downloadDone: number;
  downloadTotal: number;
}

let cached: { at: number; status: LocalBrainStatus } | null = null;

export async function localBrainStatus(force = false): Promise<LocalBrainStatus | null> {
  if (!force && cached && Date.now() - cached.at < 30_000) return cached.status;
  try {
    const status = await invoke<LocalBrainStatus>("local_brain_status");
    cached = { at: Date.now(), status };
    return status;
  } catch {
    return null; // desktop / older APK: no local brain, cloud only
  }
}

export async function downloadLocalModel(): Promise<LocalBrainStatus> {
  const status = await invoke<LocalBrainStatus>("local_brain_download");
  cached = { at: Date.now(), status };
  return status;
}

/** Trim the convo to what a 4096-token local context can hold: system + tail. */
function localMessages(convo: ChatMessage[]): { role: string; content: string }[] {
  const plain = convo
    .filter((m) => m.content && !m.images?.length && !m.docs?.length)
    .map((m) => ({
      role: m.role === "tool" ? "user" : m.role,
      content: m.role === "tool" ? `Результат инструмента: ${m.content}` : m.content,
    }));
  const system = plain.filter((m) => m.role === "system").slice(0, 1);
  const rest = plain.filter((m) => m.role !== "system");
  let budget = 9000; // chars, roughly 3000 tokens of Russian/English mix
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
    const text = await invoke<string>("local_brain_chat", {
      messages: localMessages(convo),
      maxTokens: 512,
    });
    const clean = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (!clean) return null;
    return { text: clean, toolCalls: [] };
  } catch (err) {
    console.warn("[local-brain]", err);
    return null;
  }
}
