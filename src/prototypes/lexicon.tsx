import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LexiconAppLayout from '@/features/lexicon/LexiconAppLayout';
import '@/index.css';

/**
 * Opens the site's own Lexicon section by itself, starting at the interactive reference,
 * so the prototype can be reviewed without a server. Built by vite.lexicon-prototype.config.ts.
 */

// Site artwork is served remotely. Offline, hide it rather than show broken pictures.
document.addEventListener('error', (event) => {
  const target = event.target;
  if (target instanceof HTMLImageElement && target.src.startsWith('https://')) target.style.visibility = 'hidden';
}, true);

createRoot(document.getElementById('root')!).render(
  <MemoryRouter initialEntries={['/lexicon/interactive/pollination']}>
    <Routes><Route path="*" element={<LexiconAppLayout />} /></Routes>
  </MemoryRouter>,
);
