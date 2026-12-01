// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useCalyxSpeechInput } from "./useCalyxSpeechInput";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

interface FakeResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface FakeResultEvent {
  resultIndex: number;
  results: FakeResultLike[];
}

class FakeSpeechRecognition {
  continuous = false;
  interimResults = false;
  lang = "";
  onstart: (() => void) | null = null;
  onresult: ((event: FakeResultEvent) => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  stop = vi.fn();

  constructor() {
    instances.push(this);
  }
}

let instances: FakeSpeechRecognition[] = [];
let onResultSpy = vi.fn();
let latest: ReturnType<typeof useCalyxSpeechInput> | null = null;

function Harness() {
  latest = useCalyxSpeechInput(onResultSpy);
  return null;
}

let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  instances = [];
  onResultSpy = vi.fn();
  latest = null;
  (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeSpeechRecognition;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(<Harness />);
  });
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
});

describe("useCalyxSpeechInput", () => {
  it("does not create a second recognizer while the first is still starting", () => {
    // `state` only becomes "listening" once onstart fires - calling
    // startListening() again before that must not create a second
    // recognizer, or the first one is silently orphaned.
    act(() => {
      latest!.startListening();
    });
    act(() => {
      latest!.startListening();
    });
    expect(instances).toHaveLength(1);
    expect(instances[0].start).toHaveBeenCalledTimes(1);
  });

  it("allows starting a new session once the previous one has ended", () => {
    act(() => {
      latest!.startListening();
    });
    act(() => {
      instances[0].onend?.();
    });
    act(() => {
      latest!.startListening();
    });
    expect(instances).toHaveLength(2);
  });

  it("ignores a stale recognizer's result event after a newer session has started", () => {
    act(() => {
      latest!.startListening();
    });
    const stale = instances[0];
    act(() => {
      stale.onend?.();
    });
    act(() => {
      latest!.startListening();
    });
    expect(instances).toHaveLength(2);

    act(() => {
      stale.onresult?.({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "stale transcript" } }],
      });
    });

    expect(onResultSpy).not.toHaveBeenCalled();
  });

  it("still delivers a result from the current recognizer", () => {
    act(() => {
      latest!.startListening();
    });
    const current = instances[0];
    act(() => {
      current.onresult?.({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "current transcript" } }],
      });
    });
    expect(onResultSpy).toHaveBeenCalledWith("current transcript");
  });

  it("ignores a stale recognizer's error event after a newer session has started", () => {
    act(() => {
      latest!.startListening();
    });
    const stale = instances[0];
    act(() => {
      stale.onend?.();
    });
    act(() => {
      latest!.startListening();
    });

    act(() => {
      stale.onerror?.({ error: "not-allowed" });
    });

    // The stale recognizer's error must not clear out the newer session's ref.
    expect(latest!.error).toBeNull();
  });

  it("stopListening stops whichever recognizer is currently referenced", () => {
    act(() => {
      latest!.startListening();
    });
    const recognition = instances[0];
    const staleResultHandler = recognition.onresult;
    act(() => {
      latest!.stopListening();
    });
    expect(recognition.stop).toHaveBeenCalledTimes(1);
    expect(recognition.onstart).toBeNull();
    expect(recognition.onresult).toBeNull();
    expect(recognition.onerror).toBeNull();
    expect(recognition.onend).toBeNull();
    expect(latest!.state).toBe("idle");

    act(() => {
      staleResultHandler?.({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "stale stopped transcript" } }],
      });
    });
    expect(onResultSpy).not.toHaveBeenCalled();
  });

  it("allows a fresh session after stopping and ignores the stopped session's late result", () => {
    act(() => {
      latest!.startListening();
    });
    const stopped = instances[0];
    const staleResultHandler = stopped.onresult;
    act(() => { stopped.onstart?.(); });
    expect(latest!.state).toBe("listening");

    act(() => {
      latest!.stopListening();
      latest!.startListening();
    });

    expect(instances).toHaveLength(2);
    expect(instances[1].start).toHaveBeenCalledTimes(1);

    act(() => {
      staleResultHandler?.({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "previous project transcript" } }],
      });
    });
    expect(onResultSpy).not.toHaveBeenCalled();
  });

  it("stops and detaches the recognizer when the hook unmounts", () => {
    act(() => {
      latest!.startListening();
    });
    const recognition = instances[0];
    const staleResultHandler = recognition.onresult;

    act(() => {
      root!.unmount();
      root = null;
    });

    expect(recognition.stop).toHaveBeenCalledTimes(1);
    expect(recognition.onstart).toBeNull();
    expect(recognition.onresult).toBeNull();
    expect(recognition.onerror).toBeNull();
    expect(recognition.onend).toBeNull();

    act(() => {
      staleResultHandler?.({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "late transcript" } }],
      });
    });
    expect(onResultSpy).not.toHaveBeenCalled();
  });

  it("startListening reports whether a recognizer was actually created", () => {
    let first: boolean | undefined;
    let second: boolean | undefined;
    act(() => {
      first = latest!.startListening();
    });
    act(() => {
      second = latest!.startListening();
    });
    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(instances).toHaveLength(1);
  });

  it("startListening returns false when the recognizer refuses to start", () => {
    let result: boolean | undefined;
    const throwingStart = vi.fn(() => {
      throw new Error("refused");
    });
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = class extends FakeSpeechRecognition {
      start = throwingStart;
    };
    act(() => {
      root!.unmount();
    });
    root = createRoot(container!);
    act(() => {
      root!.render(<Harness />);
    });
    act(() => {
      result = latest!.startListening();
    });
    expect(result).toBe(false);
    expect(latest!.error).toBe("Voice input could not start.");
  });

  it("can restart synchronously after the prior recognizer ends before React rerenders", () => {
    act(() => {
      latest!.startListening();
    });
    const previous = instances[0];

    act(() => {
      latest!.stopListening();
      previous.onend?.();
      latest!.startListening();
    });

    expect(instances).toHaveLength(2);
  });

  it("stops and detaches the recognizer when the hook unmounts", () => {
    act(() => {
      latest!.startListening();
    });
    const recognition = instances[0];
    const staleResultHandler = recognition.onresult;

    act(() => {
      root!.unmount();
      root = null;
    });

    expect(recognition.stop).toHaveBeenCalledTimes(1);
    expect(recognition.onstart).toBeNull();
    expect(recognition.onresult).toBeNull();
    expect(recognition.onerror).toBeNull();
    expect(recognition.onend).toBeNull();

    act(() => {
      staleResultHandler?.({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: "late transcript" } }],
      });
    });
    expect(onResultSpy).not.toHaveBeenCalled();
  });
});
