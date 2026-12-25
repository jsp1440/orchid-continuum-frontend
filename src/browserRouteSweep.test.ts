import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = fs.readFileSync('scripts/browser-route-sweep.mjs', 'utf8');

describe('browser route gate expectations', () => {
  it('keeps member-authenticated science and legacy mission views gated', () => {
    expect(source).toContain("{ path: '/calyx-science', gate: 'member' }");
    expect(source).toContain("{ path: '/mission-control?view=taxonomy-operations', gate: 'member' }");
    expect(source).toContain("{ path: '/literature', gate: 'member' }");
  });

  it('checks both public handoff aliases have a fixed role-neutral sign-in link without following it', () => {
    expect(source).toContain("{ path: '/mission-control', gate: 'handoff' }");
    expect(source).toContain("{ path: '/orchid-continuum-mission-control', gate: 'handoff' }");
    expect(source).toContain("a.href === 'https://orchid-continuum-control-panel.onrender.com/auth/login'");
    expect(source).toContain("a.getAttribute('referrerpolicy') === 'no-referrer'");
    expect(source).toContain('canonical Mission Control sign-in link absent or unsafe');
  });
});
