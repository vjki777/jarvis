/* The route indicator (hands-free with earbuds, brain/handsFree.ts): where JARVIS's voice
   goes now, beside the voice status, only while Settings ▸ Voice ▸ Hands-free with earbuds
   is on. Lit when the user can talk over JARVIS to cut it off. It is a button: a tap
   expands it to say in Russian where the voice goes and whether cutting in works
   (2026-12-30: as a plain span it looked pressable and did nothing). */
import { useState, useSyncExternalStore } from "react";
import Icon from "./Icon";
import { handsFreeNow, onHandsFreeChange } from "../brain/handsFree";
import "./route-chip.css";

const ICON = {
  earbuds: "headphones",
  wired: "headphones",
  car: "car",
  phone: "phone",
  speaker: "volume",
  other: "volume",
};

/** Short Russian name for the route; a named device keeps its own name. */
function routeName(hf) {
  const { kind, name, label } = hf.route;
  if (hf.driving) return "За рулём";
  if (kind === "phone") return "Телефон";
  if (kind === "car") return name ? `Машина: ${name}` : "Машина";
  if (kind === "speaker") return name || "Динамик";
  return name || label;
}

/** What the chip says in full (its label, tooltip and expanded text). */
function routeTitle(hf) {
  const where = routeName(hf);
  if (hf.driving) return `${where}. Ответы короткие и голосом.`;
  if (hf.bargeIn) return `Ответы в ${where}. Говори поверх Jarvis, чтобы перебить.`;
  return `Ответы: ${where}. Перебивать голосом можно только в наушниках.`;
}

export default function RouteChip() {
  const hf = useSyncExternalStore(onHandsFreeChange, handsFreeNow);
  const [open, setOpen] = useState(false);
  if (!hf || !hf.route.label) return null;
  const { kind } = hf.route;
  const title = routeTitle(hf);
  return (
    <button
      type="button"
      className={`route-chip route-chip--${kind}${hf.bargeIn || hf.driving ? " is-live" : ""}${open ? " is-open" : ""}`}
      aria-label={title}
      aria-expanded={open}
      title={title}
      onClick={() => setOpen((v) => !v)}
    >
      <Icon name={ICON[kind] ?? "volume"} size={13} />
      <span className="route-chip__text">{open ? title : routeName(hf)}</span>
    </button>
  );
}
