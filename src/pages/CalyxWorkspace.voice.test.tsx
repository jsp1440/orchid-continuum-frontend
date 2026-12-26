// @vitest-environment jsdom

/**
 * Speaking with Calyx on the real page and the real speech hooks. Only the browser's
 * speech engines and the backend calls are stand-ins; the reply text is a stub.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  loadCalyxWorkspace: vi.fn(async () => ({ capabilities: null, homepage: null, orchestrator: null, orchestratorState: "unavailable" as const, errors: [] })),
  createCalyxConversation: vi.fn(),
  getCalyxConversation: vi.fn(),
  listCalyxConversations: vi.fn(async () => ({ conversations: [], persistence_mode: "memory" })),
  sendCalyxTurn: vi.fn(),
}));
vi.mock("@/lib/calyxWorkspace", async () => ({
  ...(await vi.importActual<typeof import("@/lib/calyxWorkspace")>("@/lib/calyxWorkspace")),
  ...api,
}));

import { CalyxApiError } from "@/lib/calyxWorkspace";
import CalyxWorkspace from "./CalyxWorkspace";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });

const QUESTION = "What is the velamen, and what does it do in orchid roots?";
const ANSWER = "The stub velamen covers the root. It is **not reviewed**.\n\nA stub paper — https://doi.org/10.0000/stub";
const SPOKEN = ["The stub velamen covers the root.", "It is not reviewed.", "A stub paper.", "The source links are on the screen."];

type Utterance = { text: string; volume: number; onstart?: () => void; onend?: () => void; onerror?: (event: unknown) => void };
type Recognizer = {
  onstart?: () => void;
  onresult?: (event: unknown) => void;
  onerror?: (event: unknown) => void;
  onend?: () => void;
};

let log: string[] = [];
let queue: Utterance[] = [];
let recognizers: Recognizer[] = [];
let container: HTMLDivElement;
let root: Root;

const button = (text: string) =>
  Array.from(container.querySelectorAll("button")).find((item) => item.textContent?.includes(text)) as HTMLButtonElement | undefined;
const spoken = () => queue.filter((item) => item.volume !== 0).map((item) => item.text);

async function settle() {
  for (let index = 0; index < 12; index += 1) await act(async () => { await Promise.resolve(); });
}
async function tap(text: string) {
  const target = button(text);
  if (!target) throw new Error(`Missing button ${text}`);
  await act(async () => { target.click(); });
}
async function hear(transcript: string, recognizer = recognizers[recognizers.length - 1]) {
  await act(async () => {
    recognizer.onstart?.();
    recognizer.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript } }] });
    recognizer.onend?.();
  });
  await settle();
}

beforeEach(async () => {
  window.localStorage.clear();
  log = [];
  queue = [];
  recognizers = [];
  vi.stubGlobal("SpeechSynthesisUtterance", class { volume = 1; constructor(public text: string) {} });
  vi.stubGlobal("speechSynthesis", {
    getVoices: () => [],
    cancel: () => { log.push("cancel"); queue = []; },
    speak: (item: Utterance) => { log.push(item.volume === 0 ? "prime" : "speak"); queue.push(item); },
  });
  vi.stubGlobal("SpeechRecognition", class {
    constructor() { recognizers.push(this as Recognizer); }
    start() { log.push("microphone"); }
    stop() {}
  });
  const conversation = { conversation_id: "c1", project_id: "calyx-speak", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", persistence_mode: "memory", messages: [] as unknown[] };
  api.createCalyxConversation.mockReset().mockResolvedValue(conversation);
  api.getCalyxConversation.mockReset().mockResolvedValue({
    ...conversation,
    messages: [{ message_id: "m1", conversation_id: "c1", role: "calyx", content: ANSWER, created_at: "2026-01-01T00:00:01Z" }],
  });
  api.sendCalyxTurn.mockReset().mockImplementation(async () => {
    log.push("request");
    return { answer: ANSWER, calyx_message: { message_id: "m1" }, research: {} };
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(<MemoryRouter><CalyxWorkspace /></MemoryRouter>); });
  await settle();
  log = [];
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Talk to Calyx", () => {
  it("one tap: silence, unlock speech, listen, send what was heard, speak the actual reply", async () => {
    await tap("Talk to Calyx");
    expect(log).toEqual(["cancel", "prime", "microphone"]);
    await hear(QUESTION);
    expect(api.sendCalyxTurn).toHaveBeenCalledTimes(1);
    expect(api.sendCalyxTurn.mock.calls[0][1].message).toBe(QUESTION);
    expect(spoken()).toEqual(SPOKEN);
    expect(log.indexOf("request")).toBeLessThan(log.indexOf("speak"));
  });

  it("waits for the next tap: the microphone does not reopen by itself", async () => {
    await tap("Talk to Calyx");
    await hear(QUESTION);
    await act(async () => { queue.forEach((item) => { item.onstart?.(); item.onend?.(); }); });
    expect(recognizers).toHaveLength(1);
    expect(button("Stop speaking")).toBeUndefined();
    expect(button("Talk to Calyx")).toBeDefined();
  });

  it("stopping the microphone withdraws the invitation, so late words are not sent", async () => {
    await tap("Talk to Calyx");
    await act(async () => { recognizers[0].onstart?.(); });
    await tap("⏹ Stop");
    await hear("late words");
    expect(api.sendCalyxTurn).not.toHaveBeenCalled();
  });

  it("silences Calyx before the microphone opens for the next turn", async () => {
    await tap("Talk to Calyx");
    await hear(QUESTION);
    expect(button("Stop speaking")).toBeDefined();
    log = [];
    await tap("🎤 Voice");
    expect(log).toEqual(["cancel", "microphone"]);
    expect(button("Stop speaking")).toBeUndefined();
  });

  it("a refused turn is shown and nothing is spoken as an answer", async () => {
    api.sendCalyxTurn.mockRejectedValue(new CalyxApiError("authentication_required", "Sign in required", 401));
    await tap("Talk to Calyx");
    await hear(QUESTION);
    expect(spoken()).toEqual([]);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Sign in");
    expect((container.querySelector("#calyx-message") as HTMLTextAreaElement).value).toBe(QUESTION);
  });
});

describe("Talk to Calyx, when something else is going on", () => {
  it("Speak under a reply closes the microphone, so Calyx's own words are not sent as a question", async () => {
    await tap("Talk to Calyx");
    await hear(QUESTION);
    await tap("Talk to Calyx");
    await act(async () => { recognizers[1].onstart?.(); });
    await tap("🔊 Speak");
    await hear("The stub velamen covers the root.", recognizers[1]);
    expect(api.sendCalyxTurn).toHaveBeenCalledTimes(1);
  });

  it("a retry still speaks the reply, and a new Talk turn calls the retry off", async () => {
    vi.useFakeTimers();
    const offline = () => api.sendCalyxTurn.mockRejectedValueOnce(new CalyxApiError("network_error", "Failed to fetch"));
    offline();
    await tap("Talk to Calyx");
    await hear(QUESTION);
    expect(spoken()).toEqual([]);
    await tap("Retry now");
    await settle();
    expect(spoken()).toEqual(SPOKEN);

    offline();
    await tap("Talk to Calyx");
    await hear("first question");
    await tap("Talk to Calyx");
    for (let second = 0; second < 25; second += 1) await act(async () => { vi.advanceTimersByTime(1000); });
    await settle();
    expect(api.sendCalyxTurn).toHaveBeenCalledTimes(3);
  });

  it("a failed spoken question keeps the typed draft", async () => {
    const box = container.querySelector("#calyx-message") as HTMLTextAreaElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, "my draft");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    vi.useFakeTimers();
    const wait = async () => {
      for (let second = 0; second < 21; second += 1) await act(async () => { vi.advanceTimersByTime(1000); });
      await settle();
    };
    const offline = () => api.sendCalyxTurn.mockRejectedValueOnce(new CalyxApiError("network_error", "Failed to fetch"));
    offline();
    await tap("Talk to Calyx");
    await hear(QUESTION);
    expect(box.value).toBe(`my draft\n${QUESTION}`);
    offline();
    await wait();
    expect(api.sendCalyxTurn).toHaveBeenCalledTimes(2);
    expect(box.value).toBe(`my draft\n${QUESTION}`);
    await wait();
    expect(box.value).toBe("my draft");
    expect(spoken()).toEqual(SPOKEN);
  });

  it("leaving the page silences Calyx", async () => {
    await tap("Talk to Calyx");
    await hear(QUESTION);
    await act(async () => { root.render(<MemoryRouter />); });
    expect(queue).toEqual([]);
  });
});

describe("dictation and spoken replies", () => {
  it("dictation still only fills the box", async () => {
    await tap("🎤 Voice");
    await hear(QUESTION);
    expect(api.sendCalyxTurn).not.toHaveBeenCalled();
    expect((container.querySelector("#calyx-message") as HTMLTextAreaElement).value).toBe(QUESTION);
  });

  it("with Speak replies on, Send unlocks speech in the tap, before the reply is requested", async () => {
    await act(async () => { (container.querySelector('input[type="checkbox"]') as HTMLInputElement).click(); });
    await tap("🎤 Voice");
    await hear(QUESTION);
    log = [];
    await tap("Send");
    await settle();
    expect(log.indexOf("prime")).toBeGreaterThan(-1);
    expect(log.indexOf("prime")).toBeLessThan(log.indexOf("request"));
    expect(spoken()).toEqual(SPOKEN);
  });

  it("Stop speaking stops, and an event of the stopped reply raises no error", async () => {
    await tap("Talk to Calyx");
    await hear(QUESTION);
    const stopped = queue[0];
    await tap("Stop speaking");
    await act(async () => { stopped.onerror?.({ error: "interrupted" }); });
    expect(queue).toEqual([]);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("says so when the browser refuses or silently ignores the spoken reply", async () => {
    await tap("Talk to Calyx");
    await hear(QUESTION);
    await act(async () => { queue[0].onerror?.({ error: "not-allowed" }); });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Tap Speak under the reply");

    vi.useFakeTimers();
    await tap("🔊 Speak");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    await act(async () => { vi.advanceTimersByTime(6000); });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("Tap Speak under the reply");

    await tap("🔊 Speak");
    await act(async () => { queue[0].onstart?.(); vi.advanceTimersByTime(6000); });
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
});
