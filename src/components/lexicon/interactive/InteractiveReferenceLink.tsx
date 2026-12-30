import React from 'react';
import { Link } from 'react-router-dom';
import { getConcept } from '@/lib/lexiconInteractive';
import { FOCUS } from './TermText';

/** Shown on a Lexicon entry only when interactive material exists for it. */
export const InteractiveReferenceLink: React.FC<{ slug: string }> = ({ slug }) => getConcept(slug) ? (
  <p className="mt-5"><Link to={`/lexicon/interactive/${encodeURIComponent(slug)}`} className={`inline-flex min-h-[44px] items-center rounded-full bg-lex-accent px-5 text-[0.9375rem] font-semibold text-white ${FOCUS}`}>Explore plates and animation (prototype)</Link></p>
) : null;
