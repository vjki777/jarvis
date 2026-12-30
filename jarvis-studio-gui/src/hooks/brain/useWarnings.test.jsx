import { act, create } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useWarnings, WARNING_EXPIRE_MS, ACTION_WARNING_EXPIRE_MS } from "./useWarnings";

let view;
/** The hook's current value, read through a getter: each render replaces it. */
function mount() {
  let api;
  function Harness() {
    api = useWarnings();
    return null;
  }
  return {
    Harness,
    get api() {
      return api;
    },
  };
}
beforeEach(() => vi.useFakeTimers());
afterEach(async () => {
  await act(async () => view?.unmount());
  vi.useRealTimers();
});

it("counts a repeat instead of stacking it, newest last, under a new id", async () => {
  const h = mount();
  await act(async () => {
    view = create(<h.Harness />);
  });
  await act(async () => h.api.pushWarning("Couldn't reach Groq"));
  await act(async () => h.api.pushWarning("Mic blocked"));
  const firstId = h.api.warnings[0].id;
  await act(async () => h.api.pushWarning("Couldn't reach Groq"));
  expect(h.api.warnings.map((w) => [w.text, w.count])).toEqual([
    ["Mic blocked", 1],
    ["Couldn't reach Groq", 2],
  ]);
  expect(h.api.warnings[1].id).not.toBe(firstId);
});

it("lets a plain warning go by itself, and one with a button after longer", async () => {
  const h = mount();
  await act(async () => {
    view = create(<h.Harness />);
  });
  const run = vi.fn();
  await act(async () => h.api.pushWarning("Update ready", { label: "Get it", run }));
  await act(async () => h.api.pushWarning("Couldn't reach Groq"));
  await act(async () => vi.advanceTimersByTime(WARNING_EXPIRE_MS - 1));
  expect(h.api.warnings).toHaveLength(2);
  await act(async () => vi.advanceTimersByTime(1));
  expect(h.api.warnings.map((w) => w.text)).toEqual(["Update ready"]);
  await act(async () => vi.advanceTimersByTime(ACTION_WARNING_EXPIRE_MS));
  expect(h.api.warnings).toHaveLength(0);
});

it("a repeat restarts the clock: the count stays up for a full spell", async () => {
  const h = mount();
  await act(async () => {
    view = create(<h.Harness />);
  });
  await act(async () => h.api.pushWarning("Offline"));
  await act(async () => vi.advanceTimersByTime(WARNING_EXPIRE_MS - 1000));
  await act(async () => h.api.pushWarning("Offline"));
  await act(async () => vi.advanceTimersByTime(2000));
  expect(h.api.warnings.map((w) => w.count)).toEqual([2]);
  await act(async () => vi.advanceTimersByTime(WARNING_EXPIRE_MS));
  expect(h.api.warnings).toHaveLength(0);
});

it("says the core failed to load, with a Reload, when it did", async () => {
  vi.resetModules();
  vi.doMock("../../brain/core", () => ({ coreLoadFailure: () => "CompileError: bad magic" }));
  const { useWarnings: fresh } = await import("./useWarnings");
  let got;
  function Startup() {
    got = fresh();
    return null;
  }
  await act(async () => {
    view = create(<Startup />);
  });
  expect(got.warnings).toHaveLength(1);
  expect(got.warnings[0].text).toMatch(/не загрузился/);
  expect(got.warnings[0].action.label).toBe("Перезагрузить");
  // Has a button, so it waits longer — but still goes by itself.
  await act(async () => vi.advanceTimersByTime(WARNING_EXPIRE_MS * 2));
  expect(got.warnings).toHaveLength(1);
  await act(async () => vi.advanceTimersByTime(ACTION_WARNING_EXPIRE_MS));
  expect(got.warnings).toHaveLength(0);
  vi.doUnmock("../../brain/core");
});
