import { useEffect, useRef } from 'react';

/**
 * Runs `onAdvance` once per dwell while `active` and while the document is
 * visible. A hidden tab stops the timer outright instead of skipping ticks, so
 * a visitor who returns gets a full dwell on the photograph they left rather
 * than an advance that was already queued while they were away.
 *
 * A change of `restartKey` (the photograph on show) starts a fresh dwell, so a
 * visitor who steps with Next/Previous gets a full dwell on the photograph they
 * chose. This must not rely on focus pausing the rotation: iOS Safari does not
 * focus a button on tap.
 */
export function useRotationSchedule(
  active: boolean,
  intervalMs: number,
  onAdvance: () => void,
  restartKey?: unknown,
) {
  const advance = useRef(onAdvance);
  advance.current = onAdvance;
  useEffect(() => {
    if (!active || !(intervalMs > 0)) return;
    let timer: number | undefined;
    const stop = () => { if (timer !== undefined) window.clearTimeout(timer); timer = undefined; };
    const start = () => {
      stop();
      if (document.hidden) return;
      timer = window.setTimeout(() => { if (!document.hidden) advance.current(); start(); }, intervalMs);
    };
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener('visibilitychange', onVisibility);
    start();
    return () => { document.removeEventListener('visibilitychange', onVisibility); stop(); };
  }, [active, intervalMs, restartKey]);
}
