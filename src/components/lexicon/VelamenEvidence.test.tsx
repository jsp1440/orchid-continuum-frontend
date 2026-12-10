// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VelamenEvidence } from './VelamenEvidence';

afterEach(cleanup);

describe('Velamen scientific evidence', () => {
  it('shows observed panels and their sources only for the velamen entry', () => {
    const { rerender } = render(<VelamenEvidence conceptSlug="labellum" />);
    expect(screen.queryByRole('heading', { name: 'Inside an orchid root' })).toBeNull();
    rerender(<VelamenEvidence conceptSlug="velamen" />);
    expect(screen.getAllByRole('img')).toHaveLength(2);
    expect(screen.getByRole('img', { name: /cross section.*100 µm/i }).getAttribute('src')).toContain('4047_Fig2_HTML.jpg');
    expect(screen.getByRole('img', { name: /longitudinal section.*50 µm/i }).getAttribute('src')).toContain('4047_Fig2_HTML.jpg');
    expect(screen.getByRole('link', { name: /original figure/i }).getAttribute('href')).toContain('s00339-020-04047-7/figures/2');
    expect(screen.getByRole('link', { name: 'CC BY 4.0' }).getAttribute('href')).toContain('/by/4.0/');
  });

  it('switches views without relabeling published microscopy', () => {
    render(<VelamenEvidence conceptSlug="velamen" />);
    const cross = screen.getByRole('button', { name: 'Cross section' });
    fireEvent.click(cross);
    expect(cross.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(screen.getByRole('img', { name: /cross section/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Longitudinal section' }));
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(screen.getByRole('img', { name: /longitudinal section/i })).toBeTruthy();
  });
});
