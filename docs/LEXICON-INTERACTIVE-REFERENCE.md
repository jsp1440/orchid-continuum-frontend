# Interactive Lexicon reference (prototype)

A learning layer over the existing Orchid Lexicon at `/lexicon/interactive/:term`.
It is a prototype. No botanist has reviewed its drawings, labels or explanations, and the page says so.

The Lexicon record stays the authority for each term. This layer reads the same entries as the rest
of the section (`lexiconService.getEntries`), shows their definitions unchanged, and adds plates, steps,
video and sources beside them.

## Where things are

| Part | Location |
| --- | --- |
| Data, keyed by Lexicon slug | `src/data/lexiconInteractive/` |
| Term index, prose links, checks | `src/lib/lexiconInteractive.ts` |
| Screens | `src/components/lexicon/interactive/` |
| Pictures and video | `public/lexicon/interactive/` |
| Standalone build | `vite.lexicon-prototype.config.ts`, `src/prototypes/lexicon.tsx` |

Every Lexicon term already appears in the index with its definition and related terms.
A term gains plates, steps or video by adding data. The screens do not change.

## Add material for a term

1. Add each paper to `sources.ts` with its DOI and licence.
2. Add plates to `plates.ts`. Hotspot positions use the picture's own pixel size (`width`, `height`).
   A hotspot with a `slug` opens that term.
3. Add video to `media.ts` with its credit and a note of any changes.
4. Add a concept to `concepts.ts` that names the slug and lists the plate, sequence and media ids.
   Every statement needs `evidence`.
5. To show how several terms connect, add a concept set to the same file.
6. Run `npx vitest run src/lib/lexiconInteractive.test.ts`. It fails on unknown terms, missing sources,
   missing licences, and labels that fall outside a plate.

For a step-by-step animation, add the steps to `sequences.ts` and draw one scene component that takes
`stepId` and `reducedMotion`. Register it in `src/components/lexicon/interactive/scenes.ts`.

## Prototype terms

`pollination`, `pollinarium`, `viscidium` and `caudicle` had no Lexicon record. They are drafted in
`concepts.ts`, marked as drafts on screen, and give way as soon as a Lexicon record uses the same slug.
They are not written to the backend.

## Pictures and licences

Published figures and videos come from open-access papers under CC BY 3.0 or CC BY 4.0. Figures are
unaltered. Videos were made smaller and their sound was removed; the page states this beside each one.

Five AI-assisted draft plates are used by the prototype but are **not in this repository**. Their licence
has not been chosen and they have not been expert reviewed. `.gitignore` excludes
`public/lexicon/interactive/draft-plates/`. Without those files the viewer says that the plate is not included.

## Standalone copy

`npm run build:lexicon-prototype` writes `dist-lexicon-prototype/`. Open its `index.html` directly;
it needs no server or connection. It is the site's own Lexicon section, not a second implementation.
Remote site artwork and canonical records load only when a connection allows it.
