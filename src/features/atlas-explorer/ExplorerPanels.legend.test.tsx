// @vitest-environment jsdom
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Legend } from './ExplorerPanels';
import { elevationCss } from './elevation';

describe('rendered elevation legend', () => {
  it('places colour stops and midpoint labels at their numeric elevations', () => {
    const root = document.createElement('div');
    root.innerHTML = renderToStaticMarkup(<Legend colorMode="elevation" mode="points" activeLayers={new Set(['dem-elevation'])} />);
    const gradient = root.querySelector('[style*="linear-gradient"]')?.getAttribute('style');
    expect(gradient).toContain(`${elevationCss(0)} 0%`);
    expect(gradient).toContain(`${elevationCss(3000)} 50%`);
    expect(gradient).toContain(`${elevationCss(6000)} 100%`);
    expect(root.textContent).toContain('3,000 m');
    expect(root.textContent).not.toContain('2,500 m');
    expect(root.textContent).toContain('Elevation unavailable');
  });
});
