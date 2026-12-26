import { useCallback, useEffect, useRef, useState } from "react";

import { calyxSpokenText, splitForSpeech } from "@/lib/calyxSpokenText";

/** Long enough for a slow voice to load, short enough that silence is explained. */
const START_TIMEOUT_MS = 5000;
const BLOCKED_MESSAGE = "This browser did not start the spoken reply. Tap Speak under the reply to hear it.";

function speechSynthesisSupported() {
  return typeof window !== "undefined" && typeof window.speechSynthesis !== "undefined";
}

export function useCalyxSpeechOutput() {
  const supported = speechSynthesisSupported();
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Identifies the reply being read. An event from an earlier, cancelled reply must not
  // change the state of the current one.
  const readingRef = useRef(0);
  // The utterances are held here because a browser may drop one, and its events, once
  // nothing refers to it.
  const utterancesRef = useRef<SpeechSynthesisUtterance[]>([]);
  const timerRef = useRef<number | null>(null);

  const stopReading = useCallback(() => {
    readingRef.current += 1;
    utterancesRef.current = [];
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (supported) window.speechSynthesis.cancel();
  }, [supported]);

  const cancel = useCallback(() => {
    stopReading();
    setSpeaking(false);
  }, [stopReading]);

  /**
   * Call inside a tap. A phone or tablet browser may refuse speech that no tap asked for,
   * and a reply arrives long after the tap that requested it.
   */
  const prime = useCallback(() => {
    if (!supported) return;
    setError(null);
    const silent = new SpeechSynthesisUtterance(" ");
    silent.volume = 0;
    window.speechSynthesis.speak(silent);
  }, [supported]);

  const speak = useCallback((text: string) => {
    if (!supported) return;
    const chunks = splitForSpeech(calyxSpokenText(text));
    if (!chunks.length) return;

    stopReading();
    const reading = readingRef.current;
    const isCurrent = () => readingRef.current === reading;
    setError(null);
    setSpeaking(true);

    const fail = () => {
      if (!isCurrent()) return;
      cancel();
      setError(BLOCKED_MESSAGE);
    };
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(
      (voice) =>
        voice.lang.startsWith("en") &&
        (voice.name.includes("Natural") ||
          voice.name.includes("Google") ||
          voice.name.includes("Samantha")),
    );

    utterancesRef.current = chunks.map((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = "en-US";
      utterance.rate = 0.95;
      utterance.pitch = 1;
      if (preferred) utterance.voice = preferred;
      utterance.onstart = () => {
        if (!isCurrent() || timerRef.current === null) return;
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      };
      utterance.onerror = fail;
      if (index === chunks.length - 1) {
        utterance.onend = () => {
          if (isCurrent()) cancel();
        };
      }
      return utterance;
    });
    timerRef.current = window.setTimeout(fail, START_TIMEOUT_MS);
    utterancesRef.current.forEach((utterance) => window.speechSynthesis.speak(utterance));
  }, [cancel, stopReading, supported]);

  useEffect(() => stopReading, [stopReading]);

  return { speak, cancel, prime, speaking, error, supported };
}
