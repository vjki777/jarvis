/* The HUD's warning toasts: every domain hook pushes through `pushWarning`. */

import { useCallback, useEffect, useRef, useState } from "react";
import { coreLoadFailure } from "../../brain/core";

/** A warning with nothing to tap goes by itself after this long. */
export const WARNING_EXPIRE_MS = 8_000;
/** One with a button waits longer, but still goes: a toast that never expires hangs
 *  on screen for the whole session and reads as a permanent fault. */
export const ACTION_WARNING_EXPIRE_MS = 60_000;
/** At most this many toasts on screen; the newest win. */
export const MAX_VISIBLE_WARNINGS = 3;

/** Ids that never repeat: dismissal and expiry go by id, and two warnings pushed in the
 *  same tick must not share one (a time-based id can). */
let seq = 0;
const uid = () => `w${++seq}`;

/** The startup warning when the Rust core didn't load (main.jsx renders anyway). */
function startupWarnings() {
  if (!coreLoadFailure()) return [];
  return [
    {
      text: "Jarvis не загрузился полностью, босс, отвечать не могу. Перезагрузи.",
      action: { label: "Перезагрузить", run: () => window.location.reload() },
      id: uid(),
      count: 1,
    },
  ];
}

export function useWarnings() {
  const [warnings, setWarnings] = useState(startupWarnings);
  const timers = useRef(new Set());

  const dismissWarning = useCallback(
    (id) => setWarnings((prev) => prev.filter((w) => w.id !== id)),
    [],
  );

  /** `action` ({ label, run }) adds a button beside the text — e.g. "Get it". The same
   *  text again doesn't stack: it moves to the newest place with a count ("×2"), under a
   *  new id so a watcher (AssistSheet) sees it arrive. */
  const pushWarning = useCallback(
    (text, action) => {
      const id = uid();
      setWarnings((prev) => {
        const same = prev.find((w) => w.text === text);
        const entry = {
          text,
          action,
          id,
          count: same ? (same.count ?? 1) + 1 : 1,
        };
        return [...prev.filter((w) => w !== same), entry];
      });
      // One with a button waits longer for it; both read and go.
      const timer = setTimeout(
        () => {
          timers.current.delete(timer);
          dismissWarning(id);
        },
        action ? ACTION_WARNING_EXPIRE_MS : WARNING_EXPIRE_MS,
      );
      timers.current.add(timer);
    },
    [dismissWarning],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const t of pending) clearTimeout(t);
      pending.clear();
    };
  }, []);

  return { warnings, pushWarning, dismissWarning };
}
