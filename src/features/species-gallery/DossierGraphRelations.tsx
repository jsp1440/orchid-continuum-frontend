import type { DossierGraphRelation } from '@/lib/dossierGraphRelations';

const SHOWN_FIRST = 8;

function Rows({ relations }: { relations: DossierGraphRelation[] }) {
  return (
    <ul className="space-y-2">
      {relations.map(({ relation, label, standing, receipt }, i) => (
        <li key={i} data-testid="dossier-graph-relation" className="text-[13px] leading-snug [overflow-wrap:anywhere]">
          {relation}: <strong className="font-semibold">{label}</strong>
          <span className="block text-[12px] opacity-80">
            {standing.length ? `${standing.join(' · ')} · ` : ''}Source: {receipt.source_id || 'not stated'}
            {receipt.record_id ? `, record ${receipt.record_id}` : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** What the graph records for this taxon. The caller gives it a heading and the section summary. */
export default function DossierGraphRelations({ relations }: { relations: DossierGraphRelation[] }) {
  const rest = relations.slice(SHOWN_FIRST);
  return (
    <div data-testid="dossier-graph-relations" className="mt-3 space-y-2">
      <p className="text-[12px] opacity-80">
        Each line reads “this taxon, relation: other record”. These are recorded relations with their
        source rows, not findings confirmed by scientific review.
      </p>
      <Rows relations={relations.slice(0, SHOWN_FIRST)} />
      {rest.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-[13px] underline underline-offset-4">
            Show {rest.length} more recorded {rest.length === 1 ? 'relation' : 'relations'}
          </summary>
          <Rows relations={rest} />
        </details>
      )}
    </div>
  );
}
