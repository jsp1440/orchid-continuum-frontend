// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useRotationSchedule } from './useRotationSchedule';

let hidden = false;
const setHidden = (value: boolean) => { hidden = value; document.dispatchEvent(new Event('visibilitychange')); };
function Probe({ active, onAdvance, restartKey }: { active: boolean; onAdvance: () => void; restartKey?: number }) {
  useRotationSchedule(active, 45_000, onAdvance, restartKey);
  return null;
}
beforeEach(() => {
  vi.useFakeTimers(); hidden = false;
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

it('advances once per dwell while active', () => {
  const advance = vi.fn();
  render(<Probe active onAdvance={advance} />);
  vi.advanceTimersByTime(44_999); expect(advance).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(advance).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(90_000); expect(advance).toHaveBeenCalledTimes(3);
});
it('stops while the tab is hidden and gives a full dwell on return', () => {
  const advance = vi.fn();
  render(<Probe active onAdvance={advance} />);
  vi.advanceTimersByTime(40_000);
  setHidden(true);
  vi.advanceTimersByTime(600_000); expect(advance).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  setHidden(false);
  vi.advanceTimersByTime(44_999); expect(advance).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(advance).toHaveBeenCalledTimes(1);
});
it('does not start in a hidden tab, and stops when deactivated or unmounted', () => {
  const advance = vi.fn();
  hidden = true;
  const view = render(<Probe active onAdvance={advance} />);
  vi.advanceTimersByTime(90_000); expect(advance).not.toHaveBeenCalled();
  setHidden(false);
  view.rerender(<Probe active={false} onAdvance={advance} />);
  vi.advanceTimersByTime(90_000); expect(advance).not.toHaveBeenCalled();
  view.rerender(<Probe active onAdvance={advance} />);
  view.unmount();
  vi.advanceTimersByTime(90_000); expect(advance).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
it('starts a full dwell when the photograph changes (Next/Previous), without a queued double advance', () => {
  const advance = vi.fn();
  const view = render(<Probe active onAdvance={advance} restartKey={0} />);
  vi.advanceTimersByTime(40_000);
  view.rerender(<Probe active onAdvance={advance} restartKey={1} />);
  vi.advanceTimersByTime(44_999); expect(advance).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1); expect(advance).toHaveBeenCalledTimes(1);
  expect(vi.getTimerCount()).toBe(1);
  view.rerender(<Probe active onAdvance={advance} restartKey={1} />);
  vi.advanceTimersByTime(44_999); expect(advance).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1); expect(advance).toHaveBeenCalledTimes(2);
});
