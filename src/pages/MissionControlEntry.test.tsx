// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import MissionControlEntry from './MissionControlEntry';
import { MISSION_CONTROL_DASHBOARD, MISSION_CONTROL_SIGN_IN, legacyMissionControlView } from '@/lib/missionControlHandoff';

vi.mock('@/components/auth/ProtectedRoute', () => ({
  default: ({children}: {children: React.ReactNode}) => <div data-testid="legacy-auth-gate">{children}</div>,
}));
vi.mock('./IntelligenceCenter', () => ({default: () => <p>Legacy intelligence</p>}));
vi.mock('./TaxonomyOperations', () => ({default: () => <p>Legacy operations</p>}));
vi.mock('./TaxonomyReleases', () => ({default: () => <p>Legacy releases</p>}));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

async function mount(path: string) {
  await act(async () => root.render(<MemoryRouter initialEntries={[path]}>
    <Routes>
      <Route path="/mission-control" element={<MissionControlEntry />} />
      <Route path="/orchid-continuum-mission-control" element={<MissionControlEntry />} />
    </Routes>
  </MemoryRouter>));
}

it.each(['/mission-control','/orchid-continuum-mission-control'])('opens a public fixed CP handoff without a second frontend login: %s', async (path) => {
  await mount(path + '?token=not-forwarded&return_to=https://evil.invalid/#not-forwarded');
  expect(host.querySelector('[data-testid="legacy-auth-gate"]')).toBeNull();
  expect(host.querySelector('h1')?.textContent).toBe('Mission Control');
  const anchors = [...host.querySelectorAll('a')];
  const signIn = anchors.find(a => a.href === MISSION_CONTROL_SIGN_IN);
  const dashboard = anchors.find(a => a.href === MISSION_CONTROL_DASHBOARD);
  expect(signIn?.textContent).toContain('Open Mission Control sign-in');
  expect(dashboard?.textContent).toContain('owner, operator or viewer');
  for (const anchor of [signIn,dashboard]) {
    expect(anchor?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(anchor?.rel).toBe('noreferrer');
    expect(new URL(anchor!.href).search).toBe('');
    expect(new URL(anchor!.href).hash).toBe('');
  }
  expect(host.innerHTML).not.toContain('not-forwarded');
  expect(host.innerHTML).not.toContain('evil.invalid');
});

it.each([
  ['taxonomy-operations','Legacy operations'],
  ['taxonomy-releases','Legacy releases'],
  ['intelligence-center','Legacy intelligence'],
  ['research-operations','Legacy intelligence'],
])('preserves the legacy protected query view %s', async (view,label) => {
  await mount('/mission-control?view='+view);
  expect(host.querySelector('[data-testid="legacy-auth-gate"]')?.textContent).toContain(label);
  expect(host.querySelector(`a[href="${MISSION_CONTROL_SIGN_IN}"]`)).toBeNull();
});

it.each(['view=evil','view=taxonomy-operations&view=taxonomy-operations','view=taxonomy-operations&view=intelligence-center'])('unknown or ambiguous query cannot select a legacy view: %s', async (query) => {
  expect(legacyMissionControlView(new URLSearchParams(query))).toBeNull();
  await mount('/mission-control?'+query);
  expect(host.querySelector('[data-testid="legacy-auth-gate"]')).toBeNull();
  expect(host.querySelector(`a[href="${MISSION_CONTROL_SIGN_IN}"]`)).not.toBeNull();
});

it('changes only the two base aliases, preserving explicit private module route gates', () => {
  const app = readFileSync(resolve(process.cwd(),'src/App.tsx'),'utf8');
  for (const path of ['/mission-control','/orchid-continuum-mission-control']) {
    expect(app).toContain(`<Route path="${path}" element={<MissionControlEntry />} />`);
  }
  for (const path of ['/mission-control/calyx','/mission-control/intelligence-center','/mission-control/science','/mission-control/matrix-registry-review','/mission-control/readiness/homepage','/mission-control/knowledge-graph-readiness','/mission-control/ai-orchestration']) {
    expect(app).toContain(`<Route path="${path}" element={<ProtectedRoute`);
  }
});
