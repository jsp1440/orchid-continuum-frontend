/**
 * The structured part of `research.scientific_evidence`: topics, one entry per
 * taxon, the records behind each, comparison lines and notices.
 *
 * This extends `calyxScientificEvidence.ts` and holds to the same rules:
 *
 *   - Every part is optional and validated on its own. A part that is present
 *     but of the wrong shape becomes an `unreadable` part ("could not be
 *     displayed"). It is never read as an empty part, and it never blanks the
 *     sentences the main reader returns.
 *   - Nothing is inferred. An empty list is an empty list: it produces no line
 *     of its own, so silence is never turned into "none", "absent" or "not a
 *     synonym". Text that means something (a marker, a conservation note, what
 *     follows a synonym name) is carried exactly as the source wrote it.
 *   - A held-back record is carried as a count and the returned reason text
 *     only; no other field of it is read.
 *   - No `as` casts over unvalidated data: every value takes its type from the
 *     check that precedes it.
 */

type EdgeReference = { edge: number; citation: string | null; doi: string | null };

export type EvidenceItem = {
  references?: EdgeReference[];
  text: string;
  detail: string | null;
  /** Only ever shown as text, except a DOI that passes `doiHref`. */
  citation: string | null;
  doi: string | null;
  state: string | null;
  review: string | null;
  /** A line about this record that the page derives only from returned fields (for example the year in a citation). */
  note: string | null;
};

export type EvidenceStatement = { cls: string | null; text: string };

export type RecordsSectionKind =
  | "relationships"
  | "held_back"
  | "not_retrieved"
  | "distribution"
  | "conservation"
  | "synonymy"
  | "synonym_resolution"
  | "mycorrhiza"
  | "host_pathogen"
  | "publication"
  | "area_taxa"
  | "area_other_writings"
  | "vernacular_names"
  | "vernacular_lookup"
  | "infrageneric_placement"
  | "group_taxa"
  | "group_narrower"
  | "group_candidates"
  | "group_other_writings"
  | "remark_pollinator"
  | "pollinator_taxa"
  | "remark_text"
  | "hybrid_formula"
  | "parent_nothotaxa"
  | "parent_entries_not_matched";

export type RecordsSection =
  | { unreadable: true; kind: RecordsSectionKind }
  /** A key under `evidence` this page does not know: that part could not be displayed. */
  | { unreadable: true; kind: "unknown"; name: string }
  | {
      unreadable: false;
      kind: RecordsSectionKind;
      /** Evidence state as returned (for example "documented"), or null when not returned. */
      state: string | null;
      /** Review state as returned (for example "UNREVIEWED"), or null when not returned. */
      review: string | null;
      citation: string | null;
      /** For example "18 of 18 shown". Only built from counts the backend returned. */
      counts: string | null;
      items: EvidenceItem[];
      statements: EvidenceStatement[];
      /** For example "No records attached." or "Not checked against the publication."; from returned flags only. */
      note: string | null;
    };

export type SubjectScope = "subject" | "area" | "vernacular" | "group" | "pollinator" | "direct_subtaxon" | "contextual_parent_species";

export type EvidenceSubject =
  | { unreadable: true }
  | {
      unreadable: false;
      scope: SubjectScope;
      label: string | null;
      kgNodeId: number | null;
      status: string | null;
      sentences: string[];
      askedAs: string | null;
      alsoAskedAs: string[];
      explanation: string | null;
      /** The returned note that labels a contextual (species-level) scope of a subtaxon turn. */
      contextNote: string | null;
      sections: RecordsSection[];
    };

export type StructuredEvidence = {
  topics: string[];
  topicsUnreadable: boolean;
  subjects: EvidenceSubject[];
  comparison: string[];
  comparisonUnreadable: boolean;
  notices: string[];
  noticesUnreadable: boolean;
  /** What the backend says it holds records for but could not list (`held_without_list`), as returned. */
  heldWithoutList: string | null;
  /** True when a subtaxon turn carries a direct scope and a contextual scope. */
  isSubtaxonTurn: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

/** A list of non-blank strings, kept word for word. `null` when it is not such a list. */
function strictStrings(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") return null;
    if (item.trim()) out.push(item);
  }
  return out;
}

/** A DOI becomes a link target only when it has the DOI shape; nothing else from the data is ever a link. */
const DOI_PATTERN = /^10\.\d{4,9}\/\S+$/;
export function doiHref(doi: string | null): string | null {
  return doi !== null && DOI_PATTERN.test(doi) ? `https://doi.org/${doi}` : null;
}

function statementsOf(value: unknown): EvidenceStatement[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;
  const out: EvidenceStatement[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const text = str(item.statement);
    if (text === null) return null;
    out.push({ cls: str(item.class), text });
  }
  return out;
}

function sourceCitation(value: unknown): string | null | undefined {
  // undefined: present but unreadable; null: no citation returned.
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) return undefined;
  if (value.citation_text !== undefined && value.citation_text !== null && typeof value.citation_text !== "string") return undefined;
  return str(value.citation_text);
}

function shownOf(shown: unknown, projected: unknown, listed: unknown): string | null {
  const s = count(shown);
  const total = count(listed) ?? count(projected);
  if (s === null || total === null) return s === null ? null : `${s} shown`;
  return `${s} of ${total} shown`;
}

type Build = { items: EvidenceItem[]; counts: string | null; note?: string | null };

function section(kind: RecordsSectionKind, raw: Record<string, unknown>, build: Build): RecordsSection | null {
  const citation = sourceCitation(raw.source);
  const statements = statementsOf(raw.statements);
  if (citation === undefined || statements === null) return { unreadable: true, kind };
  const state = raw.state === undefined || raw.state === null ? null : str(raw.state);
  const review = raw.review_state === undefined || raw.review_state === null ? null : str(raw.review_state);
  return { unreadable: false, kind, state, review, citation, counts: build.counts, items: build.items, statements, note: build.note ?? null };
}

function item(text: string | null, rest: Partial<EvidenceItem> = {}): EvidenceItem | null {
  if (text === null) return null;
  return { text, detail: null, citation: null, doi: null, state: null, review: null, note: null, ...rest };
}

function all<T>(values: unknown, each: (value: unknown) => T | null): T[] | null {
  if (!Array.isArray(values)) return null;
  const out: T[] = [];
  for (const value of values) {
    const built = each(value);
    if (built === null) return null;
    out.push(built);
  }
  return out;
}

// A group may omit withheld sources. Bind only the projected subset, never
// zip it to edge_ids by position or spread a shared citation across the group.
function edgeReferences(raw: Record<string, unknown>): EdgeReference[] | null {
  const edges = raw.edge_ids;
  if (!Array.isArray(edges) || !edges.length || !edges.every(id => Number.isSafeInteger(id) && id > 0)) return null;
  const remaining = new Set(edges);
  if (remaining.size !== edges.length) return null;
  return all<EdgeReference>(raw.source_references, ref => {
    if (!isRecord(ref) || typeof ref.kg_edge_id !== "number" || !remaining.delete(ref.kg_edge_id)) return null;
    if (ref.citation_text_withheld !== undefined && ref.citation_text_withheld !== false) return null;
    if (ref.citation_text != null && typeof ref.citation_text !== "string") return null;
    if (ref.doi != null && typeof ref.doi !== "string") return null;
    const citation = str(ref.citation_text);
    const doi = str(ref.doi);
    return citation || doi ? { edge: ref.kg_edge_id, citation, doi } : null;
  });
}

function relationshipItem(value: unknown): EvidenceItem | null {
  if (!isRecord(value)) return null;
  const hasProjectedReferences = "source_references" in value;
  const isMultiEdgeGroup = Array.isArray(value.edge_ids) && value.edge_ids.length > 1;
  const refs = hasProjectedReferences ? edgeReferences(value) : isMultiEdgeGroup ? [] : undefined;
  if (refs === null) return null;
  const citation = value.citation_text;
  if (citation !== undefined && citation !== null && typeof citation !== "string") return null;
  const doi = value.doi;
  if (doi !== undefined && doi !== null && typeof doi !== "string") return null;
  return item(str(value.statement), {
    ...(refs === undefined ? { citation: str(citation), doi: str(doi) } : { references: refs }),
    state: str(value.state),
    review: str(value.review_state_plain),
    detail: str(value.partner),
  });
}

function heldBackItem(value: unknown): EvidenceItem | null {
  // Only the count and the returned reason text are read. Nothing else about a
  // held-back record is looked at, whatever the data holds.
  if (!isRecord(value)) return null;
  const n = count(value.count);
  const reason = str(value.statement);
  if (reason === null) return null;
  return item(reason, { detail: n === null ? null : `${n} held back` });
}

function notRetrievedItem(value: unknown): EvidenceItem | null {
  return isRecord(value) ? item(str(value.statement)) : null;
}

function plainSections(evidence: Record<string, unknown>): RecordsSection[] {
  const out: RecordsSection[] = [];
  const simple: Array<[RecordsSectionKind, (value: unknown) => EvidenceItem | null]> = [
    ["relationships", relationshipItem],
    ["held_back", heldBackItem],
    ["not_retrieved", notRetrievedItem],
  ];
  for (const [kind, each] of simple) {
    const raw = evidence[kind];
    if (raw === undefined || raw === null) continue;
    const items = all(raw, each);
    if (items === null) out.push({ unreadable: true, kind });
    else if (items.length) {
      out.push({ unreadable: false, kind, state: null, review: null, citation: null, counts: null, items, statements: [], note: null });
    }
    // An empty list adds nothing: it is not a finding.
  }
  return out;
}

function distributionSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "distribution" };
  const areas = all(raw.areas, (value) => {
    if (!isRecord(value)) return null;
    // The area as the source wrote it, marker included, is the displayed text.
    return item(str(value.as_written_by_source) ?? str(value.area));
  });
  if (areas === null) return { unreadable: true, kind: "distribution" };
  return section("distribution", raw, { items: areas, counts: shownOf(raw.areas_shown, raw.areas_projected, raw.areas_listed) });
}

function conservationSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "conservation" };
  const notes = all(raw.notes, (value) => (isRecord(value) ? item(str(value.note_as_written_by_source)) : null));
  if (notes === null) return { unreadable: true, kind: "conservation" };
  return section("conservation", raw, { items: notes, counts: null });
}

function synonymySection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "synonymy" };
  const synonyms = all(raw.synonyms, (value) => {
    if (!isRecord(value)) return null;
    const after = value.text_after_name_as_written_by_source;
    if (after !== undefined && after !== null && typeof after !== "string") return null;
    return item(str(value.name_with_authorship), { detail: str(after) });
  });
  if (synonyms === null) return { unreadable: true, kind: "synonymy" };
  return section("synonymy", raw, { items: synonyms, counts: shownOf(raw.synonyms_shown, raw.synonyms_projected, raw.synonyms_listed) });
}

function resolutionSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "synonym_resolution" };
  const candidates = all(raw.candidates, (value) => {
    if (!isRecord(value)) return null;
    return item(str(value.synonym_as_written), { detail: str(value.accepted_label) });
  });
  if (candidates === null) return { unreadable: true, kind: "synonym_resolution" };
  // `records_attached: false` is stated as a plain fact; the returned explanation sits beside it.
  return section("synonym_resolution", raw, { items: candidates, counts: null, note: raw.records_attached === false ? "No records attached to this name lookup." : null });
}

function publicationSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "publication" };
  const places = all(raw.places, (value) => {
    if (!isRecord(value)) return null;
    const year = value.year;
    if (year !== undefined && year !== null && !(typeof year === "number" && Number.isInteger(year))) return null;
    if (value.withheld_by_privacy_gate !== undefined && typeof value.withheld_by_privacy_gate !== "boolean") return null;
    // Withheld: nothing else of the record is read.
    if (value.withheld_by_privacy_gate === true) return item("Place of publication withheld by the privacy gate.");
    // The citation exactly as the checklist wrote it: no expansion, no link.
    return item(str(value.as_written_by_source), {
      detail: str(value.checklist_row_name),
      note: typeof year === "number" ? `year in parentheses in the citation: ${year}` : "No year is given for this citation (see the statements below).",
    });
  });
  if (places === null) return { unreadable: true, kind: "publication" };
  return section("publication", raw, {
    items: places,
    counts: null,
    note: raw.is_verified_publication === false ? "Not checked against the publication." : "Whether this was checked against the publication is not reported.",
  });
}

/**
 * What one checklist lists for an area name. Never called a flora, a species count or occurrence
 * records. A marker of the source is carried verbatim; the page gives it no meaning. Other
 * writings of the area name are separate statements with their own counts, never merged.
 */
function areaSections(raw: unknown): RecordsSection[] {
  if (raw === undefined || raw === null) return [];
  if (!isRecord(raw)) return [{ unreadable: true, kind: "area_taxa" }];
  const taxa = all(raw.taxa, (value) => {
    if (!isRecord(value)) return null;
    const marker = value.source_marker;
    if (marker !== undefined && marker !== null && typeof marker !== "string") return null;
    const tags = value.source_tags === undefined || value.source_tags === null ? [] : strictStrings(value.source_tags);
    if (tags === null) return null;
    const areaWritten = value.area_as_written_by_source;
    if (areaWritten !== undefined && areaWritten !== null && typeof areaWritten !== "string") return null;
    // Where the taxon's own writing of the area is present it is shown as written (marker in place);
    // nothing is rebuilt from the separate fields. Where it is absent or withheld (null), the
    // separate marker and tags are shown as they were returned.
    const written = typeof areaWritten === "string" && areaWritten !== ""
      ? `area as written by the source: ${areaWritten}`
      : [
          typeof marker === "string" && marker !== "" ? `marker as written by the source: ${marker}` : null,
          tags.length ? `tags as written by the source: ${tags.join(" ")}` : null,
        ].filter((part): part is string => part !== null).join(" \u00b7 ");
    return item(str(value.taxon), { detail: str(value.checklist_row_name), note: written || null });
  });
  const out: RecordsSection[] = [];
  if (taxa === null) out.push({ unreadable: true, kind: "area_taxa" });
  else {
    const notFound = raw.resolution === "NOT_FOUND";
    const wholeMarker = count(raw.taxa_listed_with_a_marker);
    const shownMarker = count(raw.taxa_shown_with_a_marker);
    const markerLines = shownMarker !== null && wholeMarker !== null
      ? (raw.all_listed_taxa_shown === true
        ? [`Taxa with a marker: ${shownMarker}.`]
        : [`Taxa with a marker in the list shown: ${shownMarker}.`, `Taxa with a marker in the whole list: ${wholeMarker}.`])
      : wholeMarker !== null ? [`Taxa listed with a marker: ${wholeMarker}.`] : [];
    const note = [
      raw.is_occurrence_record === false ? "Not an occurrence record." : null,
      raw.is_a_flora_or_species_count === false ? "Not a flora or a species count." : null,
      ...markerLines,
    ].filter((part): part is string => part !== null).join(" ");
    out.push(section("area_taxa", raw, {
      items: taxa,
      counts: notFound ? "nothing retrieved under this exact name" : shownOf(raw.taxa_shown, null, raw.taxa_listed),
      note: note || null,
    }) ?? { unreadable: true, kind: "area_taxa" });
  }
  const other = raw.other_writings;
  if (other !== undefined && other !== null) {
    const writings = all(other, (value) => {
      if (!isRecord(value)) return null;
      if (value.taxa_listed !== undefined && value.taxa_listed !== null && count(value.taxa_listed) === null) return null;
      const n = count(value.taxa_listed);
      return item(str(value.label), { detail: n === null ? null : `${n} taxa listed by the checklist under this writing` });
    });
    if (writings === null) out.push({ unreadable: true, kind: "area_other_writings" });
    else if (writings.length) out.push({ unreadable: false, kind: "area_other_writings", state: null, review: null, citation: null, counts: null, items: writings, statements: [], note: null });
  }
  return out;
}

const NOT_FOUND_COUNTS = "nothing retrieved under this exact name";

/** A row held back by the privacy gate is said as that; it is never counted as unread or as failed. */
function withHeld(counts: string | null, held: unknown): string | null {
  const n = count(held);
  return n !== null && n > 0 ? `${counts ?? "0 shown"} \u00b7 ${n} held back by the privacy gate` : counts;
}

function optionalString(value: unknown): string | null | undefined {
  // undefined: present but not text (unreadable); null: not returned.
  if (value === undefined || value === null) return null;
  return typeof value === "string" ? str(value) : undefined;
}

/** "genus + group" as one writing, or null when not given, or undefined when malformed. */
function groupWriting(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) return undefined;
  const genus = str(value.genus);
  const group = str(value.group);
  if (group === null) return undefined;
  return genus ? `${genus} ${group}` : group;
}

/** A common name of a taxon, with the parenthesised text after it exactly as written; never a language, country or identification. */
function vernacularNamesSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "vernacular_names" };
  const names = all(raw.names, (value) => {
    if (!isRecord(value)) return null;
    const tag = optionalString(value.tag_as_written);
    const later = optionalString(value.later_tag_in_same_group_not_assigned);
    if (tag === undefined || later === undefined) return null;
    const given = count(value.given_for_n_taxa);
    const notes = [
      later !== null ? `The source writes (${later}) after a later name of the same group and does not say whether it applies to this name; it is not attached.` : null,
      given !== null && given > 1 ? `The checklist gives this name for ${given} taxa.` : null,
    ].filter((part): part is string => part !== null);
    // A name whose text is not in the data is said to be missing here; it is not dropped silently.
    if (value.name_as_written === null) return item("A name is not shown here (see the statements).", { note: notes.join(" \u00b7 ") || null });
    const name = str(value.name_as_written);
    if (name === null) return null;
    return item(tag !== null ? `${name} (${tag})` : name, { note: notes.join(" \u00b7 ") || null });
  });
  if (names === null) return { unreadable: true, kind: "vernacular_names" };
  return section("vernacular_names", raw, {
    items: names,
    counts: names.length ? withHeld(shownOf(raw.names_shown, raw.names_projected, raw.names_listed), raw.names_held_back_by_privacy_gate) : null,
    note: raw.is_identification === false ? "A common name is not an identification." : null,
  });
}

function vernacularLookupSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "vernacular_lookup" };
  const taxa = all(raw.taxa, (value) => {
    if (!isRecord(value)) return null;
    const name = str(value.name_as_written);
    const tag = optionalString(value.tag_as_written);
    if (name === null || tag === undefined) return null;
    return item(str(value.taxon_label), { note: `name as the source writes it: ${tag !== null ? `${name} (${tag})` : name}` });
  });
  if (taxa === null) return { unreadable: true, kind: "vernacular_lookup" };
  const notFound = raw.state === "NOT_FOUND";
  const heldWithout = raw.state === "WITHHELD";
  const note = [
    raw.is_identification === false ? "Not an identification." : null,
    taxa.length > 1 ? "Several taxa are listed; none is marked as the answer." : null,
  ].filter((part): part is string => part !== null).join(" ");
  // The statements of this block arrive under `items`.
  return section("vernacular_lookup", { ...raw, statements: raw.items }, { items: taxa, counts: notFound ? NOT_FOUND_COUNTS : heldWithout ? "records are held; none could be listed" : `${taxa.length} listed`, note: note || null });
}

const TERM_KINDS: Record<string, string> = {
  rank_as_written: "a rank word as written",
  informal_grouping_as_written: "an informal grouping as written",
};

/** What one checklist writes in a remark about a placement below the genus; the words are the source's own. */
function placementSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "infrageneric_placement" };
  const placements = all(raw.placements, (value) => {
    if (!isRecord(value)) return null;
    const terms = all(value.terms, (term) => {
      if (!isRecord(term)) return null;
      const written = str(term.as_written_by_source);
      const kind = str(term.kind);
      if (written === null) return null;
      return `"${written}"${kind !== null ? ` (${TERM_KINDS[kind] ?? `kind as returned: ${kind}`})` : ""}`;
    });
    if (terms === null) return null;
    const more = value.more_text_in_remark === true ? "The remark has further text that was not read." : null;
    return item(str(value.piece_of_remark_read), {
      detail: str(value.checklist_row_name),
      note: [terms.length ? `terms: ${terms.join("; ")}` : null, more].filter((part): part is string => part !== null).join(" \u00b7 ") || null,
    });
  });
  if (placements === null) return { unreadable: true, kind: "infrageneric_placement" };
  const shown = count(raw.terms_shown);
  return section("infrageneric_placement", raw, {
    items: placements,
    counts: shown !== null ? `${shown} terms shown` : null,
    note: raw.is_a_classification_by_the_continuum === false ? "What one checklist writes in a remark; not a classification by the Continuum." : "What one checklist writes in a remark.",
  });
}

function writingsItems(value: unknown): EvidenceItem[] | null {
  return all(value, (one) => {
    if (!isRecord(one)) return null;
    if (one.taxa_listed !== undefined && one.taxa_listed !== null && count(one.taxa_listed) === null) return null;
    const n = count(one.taxa_listed);
    return item(str(one.label), { detail: n === null ? null : `${n} taxa listed by the checklist under this writing` });
  });
}

/** The taxa one checklist lists under a group (its remark text); narrower groups and other writings are separate sections. */
function groupSections(raw: unknown): RecordsSection[] {
  if (raw === undefined || raw === null) return [];
  if (!isRecord(raw)) return [{ unreadable: true, kind: "group_taxa" }];
  const out: RecordsSection[] = [];
  const asked = groupWriting(raw.asked);
  const askedAs = groupWriting(raw.asked_as);
  const taxa = asked === undefined || askedAs === undefined ? null : all(raw.taxa, (value) => {
    if (!isRecord(value)) return null;
    const more = value.more_text_in_remark === true ? "The remark has further text that was not read." : null;
    const piece = str(value.piece_of_remark_read);
    return item(str(value.taxon), {
      detail: str(value.checklist_row_name),
      note: [piece !== null ? `remark as written: ${piece}` : null, more].filter((part): part is string => part !== null).join(" \u00b7 ") || null,
    });
  });
  if (taxa === null) out.push({ unreadable: true, kind: "group_taxa" });
  else {
    const notFound = raw.resolution === "NOT_FOUND";
    const alsoNarrower = count(raw.taxa_listed_also_in_a_narrower_group);
    const withMore = count(raw.taxa_listed_with_more_text_in_remark);
    const offset = count(raw.offset);
    const cut = raw.all_listed_taxa_shown === false && !notFound;
    const note = [
      askedAs !== null ? `Asked as "${askedAs}"${asked !== null ? `; the checklist's writing: "${asked}"` : ""}.` : null,
      raw.is_a_classification_by_the_continuum === false ? "What one checklist writes in a remark; not a classification by the Continuum." : null,
      raw.is_the_list_of_the_taxa_of_the_group === false ? "This is not the list of the taxa of the group." : null,
      cut ? `The list is cut${typeof raw.order === "string" ? ` (order returned: ${raw.order}` : ""}${offset !== null ? `, from offset ${offset}` : ""}${typeof raw.order === "string" ? ")" : ""}.` : null,
      alsoNarrower ? `${alsoNarrower} of the listed taxa also carry a term written after this one in the same remark.` : null,
      withMore ? `${withMore} of the listed taxa have further text in the remark that was not read.` : null,
    ].filter((part): part is string => part !== null).join(" ");
    out.push(section("group_taxa", raw, {
      items: taxa,
      counts: notFound
        ? (Array.isArray(raw.candidates) && raw.candidates.length ? "not found under this exact writing (see the groups the checklist writes differently)" : NOT_FOUND_COUNTS)
        : shownOf(raw.taxa_shown, null, raw.taxa_listed),
      note: note || null,
    }) ?? { unreadable: true, kind: "group_taxa" });
  }
  // A group not found: the groups the checklist writes differently. None of them was read.
  const candidates = raw.candidates;
  if (candidates !== undefined && candidates !== null) {
    const items = writingsItems(candidates);
    if (items === null) out.push({ unreadable: true, kind: "group_candidates" });
    else if (items.length) {
      const cut = raw.candidates_truncated === true ? " The list of these groups is cut." : "";
      out.push({
        unreadable: false, kind: "group_candidates", state: null, review: null, citation: null, counts: null, items, statements: [],
        note: `Written differently by the source. ${raw.candidates_read === false ? "None of these was read." : "Whether any of these was read is not reported."} They are not a result list.${cut}`,
      });
    }
  }
  for (const [key, kind] of [["narrower_groups", "group_narrower"], ["other_writings", "group_other_writings"]] as const) {
    const value = raw[key];
    if (value === undefined || value === null) continue;
    const items = writingsItems(value);
    if (items === null) out.push({ unreadable: true, kind });
    else if (items.length) out.push({ unreadable: false, kind, state: null, review: null, citation: null, counts: null, items, statements: [], note: null });
  }
  return out;
}

function remarkLine(piece: string | null, more: boolean): string | null {
  return piece !== null ? `remark as written: ${piece}${more ? " (the remark has further text that was not read)" : ""}` : null;
}

/** Pollinators named in a checklist's remark: a compiler's statement, never an observation or a cited record. */
function remarkPollinatorSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "remark_pollinator" };
  const pieces: string[] = [];
  const names = all(raw.pollinator_names, (value) => {
    if (!isRecord(value)) return null;
    const hint = optionalString(value.hint_of_source);
    const qualifier = optionalString(value.qualifier_of_source);
    const introducer = optionalString(value.introducer_as_written_by_source);
    const derivation = optionalString(value.name_derivation);
    const piece = optionalString(value.remark_piece);
    const stored = optionalString(value.stored_name ?? value.name);
    if (hint === undefined || qualifier === undefined || introducer === undefined || derivation === undefined || piece === undefined || stored === undefined) return null;
    if (piece !== null && !pieces.includes(piece)) pieces.push(piece);
    const written = str(value.name_as_written_by_source);
    return item(written, {
      note: [
        introducer !== null ? `introduced in the remark as: ${introducer}` : null,
        qualifier !== null ? `qualifier as written: ${qualifier}` : null,
        hint !== null && !(written ?? "").includes(hint) ? `hint as written: ${hint}` : null,
        // The stored name is the name it is stored and found under; it is not the source's writing.
        stored !== null && derivation !== null && derivation !== "as_written" && stored !== written ? `name stored and found under: ${stored} (derivation, code as returned: ${derivation})` : null,
      ].filter((part): part is string => part !== null).join(" \u00b7 ") || null,
    });
  });
  if (names === null) return { unreadable: true, kind: "remark_pollinator" };
  const note = [
    "A compiler's statement in a checklist remark: not an observation and not a cited record.",
    raw.establishes_pollination === false ? "It does not establish pollination." : null,
    ...pieces.map((piece) => remarkLine(piece, raw.remark_has_unread_text === true)),
  ].filter((part): part is string => part !== null).join(" ");
  return {
    unreadable: false,
    kind: "remark_pollinator",
    state: null,
    review: null,
    citation: str(raw.citation_text),
    counts: withHeld(shownOf(raw.names_shown, raw.names_projected, raw.names_listed), raw.names_held_back_by_privacy_gate),
    items: names,
    statements: [],
    note,
  };
}

/** Taxa whose checklist remark names an insect: only remarks were read, never the cited interaction records. */
function pollinatorTaxaSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "pollinator_taxa" };
  const taxa = all(raw.taxa, (value) => {
    if (!isRecord(value)) return null;
    const introducer = optionalString(value.introducer_as_written);
    const qualifier = optionalString(value.qualifier_as_written);
    const hint = optionalString(value.source_hint_as_written);
    const written = optionalString(value.name_as_written);
    const piece = optionalString(value.remark_piece_as_written);
    const later = value.later_writings_as_written === undefined || value.later_writings_as_written === null ? [] : strictStrings(value.later_writings_as_written);
    if (introducer === undefined || qualifier === undefined || hint === undefined || written === undefined || piece === undefined || later === null) return null;
    return item(str(value.taxon), {
      detail: str(value.checklist_row_name),
      note: [
        written !== null ? `name as written in the remark: ${written}` : null,
        introducer !== null ? `introduced as: ${introducer}` : null,
        qualifier !== null ? `qualifier as written: ${qualifier}` : null,
        hint !== null && !(written ?? "").includes(hint) ? `hint as written: ${hint}` : null,
        later.length ? `the same name is written again in the remark: ${later.join("; ")}` : null,
        value.source_list_open_ended === true ? "The remark goes on after its list of names." : null,
        remarkLine(piece, value.remark_has_unread_text === true),
      ].filter((part): part is string => part !== null).join(" \u00b7 ") || null,
    });
  });
  if (taxa === null) return { unreadable: true, kind: "pollinator_taxa" };
  const notFound = raw.resolution === "NOT_FOUND";
  const note = [
    raw.cited_interaction_records_searched === false ? "Only the checklist's remarks were read; the cited interaction records were not searched by this insect name." : null,
    raw.is_observation === false ? "Not an observation." : null,
    raw.is_pollination_established === false ? "Pollination is not established." : null,
    raw.is_resolved_animal_taxon === false ? "The insect name is text of the remarks, not a resolved animal taxon." : null,
  ].filter((part): part is string => part !== null).join(" ");
  return section("pollinator_taxa", raw, { items: taxa, counts: notFound ? NOT_FOUND_COUNTS : shownOf(raw.taxa_shown, null, raw.taxa_naming), note: note || null });
}

const WITHHELD_REMARK = "The checklist has a remark here. Its text is held back by the privacy gate and is not shown.";

/** The whole remark of a checklist row, quoted. A withheld text is said once as held back and nothing of it is read. */
function remarkTextSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "remark_text" };
  let withheld = 0;
  const remarks = all(raw.remarks, (value) => {
    if (!isRecord(value)) return null;
    if (value.remark_text_withheld === true) {
      // Nothing else of a withheld remark is read: no text, no length, no count of taxa.
      withheld += 1;
      return item(WITHHELD_REMARK);
    }
    const text = str(value.remark_as_written_by_source);
    const shared = value.taxa_with_this_text === undefined || value.taxa_with_this_text === null ? null : count(value.taxa_with_this_text);
    if (value.taxa_with_this_text !== undefined && value.taxa_with_this_text !== null && shared === null) return null;
    return item(text, {
      note: [
        value.remark_text_cut === true ? "The text is cut." : null,
        shared !== null && shared > 1 ? `When the graph was built, ${shared} taxa of the graph carried exactly this text; sharing a text says nothing about those taxa being related.` : null,
      ].filter((part): part is string => part !== null).join(" ") || null,
    });
  });
  if (remarks === null) return { unreadable: true, kind: "remark_text" };
  // The backend counts a remark whose text it holds back apart from the shown ones (`remarks_shown`). An older backend counted it
  // as shown: when the field and the per-remark flags do not add up, the flags decide.
  const reported = count(raw.remarks_shown);
  const shownText = reported !== null && reported + withheld === remarks.length ? reported : remarks.length - withheld;
  const built = section("remark_text", raw, {
    items: remarks,
    counts: remarks.length ? `${shownText} shown${withheld ? ` \u00b7 ${withheld} held back by the privacy gate` : ""}` : null,
    note: [
      raw.is_a_finding === false ? "The compiler's own words, quoted as the checklist writes them; not a finding of the Continuum." : null,
      remarks.length && withheld === 0 && raw.all_stored_remarks_shown === false ? "Not every stored remark of the checklist is shown here." : null,
      !remarks.length && raw.is_evidence_of_no_doubt === false ? "A taxon without a remark here is not thereby undisputed." : null,
    ].filter((part): part is string => part !== null).join(" ") || null,
  });
  return built;
}

const PARENT_REASONS: Record<string, string> = {
  formula_hedged_by_the_source: "not matched: the source hedges the formula",
  parent_carries_a_qualifier_of_the_source: "not matched: the source qualifies this parent",
  no_active_taxon_with_that_label: "not matched: no taxon of the graph carries that name",
  several_active_taxa_with_that_label: "not matched: several taxa carry that name, none is chosen",
  only_an_implied_species_concept_has_that_label: "not matched: only a species-level name that the checklist lists through rows below the species carries that name",
  parent_not_named_by_source: "the source names no parent here",
};

function reasonText(code: string | null): string {
  if (code === null) return "not matched";
  return PARENT_REASONS[code] ?? `not matched (reason code as returned: ${code})`;
}

/** What a nothotaxon's own row writes as its formula: parents are names with how they were read and matched, never identities. */
function hybridFormulaSection(raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind: "hybrid_formula" };
  const formulas = all(raw.formulas, (value) => {
    if (!isRecord(value)) return null;
    const before = optionalString(value.qualifier_before);
    const after = optionalString(value.qualifier_after);
    if (before === undefined || after === undefined) return null;
    const parents = all(value.parents, (one) => {
      if (!isRecord(one)) return null;
      const written = optionalString(one.as_written_by_source);
      const expanded = optionalString(one.as_expanded);
      const rule = optionalString(one.expansion_rule);
      const reason = optionalString(one.not_matched_reason);
      const position = count(one.position);
      const byName = optionalString(one.matched_by_name_to);
      const impliedKey = optionalString(one.matched_to_implied_species_concept);
      const matchedLabel = optionalString(one.matched_taxon_label);
      if (one.is_implied_species_concept !== undefined && typeof one.is_implied_species_concept !== "boolean") return null;
      if (written === undefined || expanded === undefined || rule === undefined || reason === undefined || byName === undefined || impliedKey === undefined || matchedLabel === undefined) return null;
      // The boolean is the backend's own statement that the match is to an implied species concept; an older backend sends only the key.
      const implied = one.is_implied_species_concept === true || impliedKey !== null;
      const named = matchedLabel !== null ? ` \u201c${matchedLabel}\u201d` : "";
      const match = implied
        ? `matched by name to${named || " a species-level name"}, which the graph holds as an implied species concept (a species-level name derived from rows below the species, not a taxon of the checklist; a match by name, not a verified identity)`
        : byName !== null
          ? `matched by name to ${matchedLabel !== null ? `the taxon of the graph labelled${named}` : "a taxon of the graph"} (a match by name, not a verified identity)`
          : reasonText(reason);
      return [
        `Parent ${position ?? "?"}: ${written !== null ? `written \u201c${written}\u201d` : "no name written"}`,
        expanded !== null && expanded !== written ? `read as \u201c${expanded}\u201d${rule !== null ? ` (rule, code as returned: ${rule})` : ""}` : null,
        one.carries_a_qualifier === true ? "the source qualifies this parent; the qualifier is part of the name as written" : null,
        match,
      ].filter((part): part is string => part !== null).join(" \u00b7 ");
    });
    if (parents === null) return null;
    const after2 = value.text_after_formula_not_read;
    return item(str(value.formula_as_written), {
      detail: str(value.checklist_row_name),
      note: [
        value.state === "parents_stated_unknown" ? "The source states that the parents are unknown (its own words, as written)." : null,
        before !== null ? `the source writes before the formula: ${before}` : null,
        after !== null ? `the source writes after the formula: ${after}` : null,
        value.all_parents_shown === false ? "Not every parent the formula names is shown here." : null,
        value.more_text_in_remark === true || (after2 !== undefined && after2 !== null && after2 !== false) ? "The remark has further text that was not read." : null,
        ...parents,
      ].filter((part): part is string => part !== null).join("\n") || null,
    });
  });
  if (formulas === null) return { unreadable: true, kind: "hybrid_formula" };
  return section("hybrid_formula", raw, {
    items: formulas,
    counts: formulas.length ? shownOf(raw.formulas_shown, null, null) : null,
    note: [
      "What the checklist's own row for this name writes; a compiler's statement, not a finding about the parentage.",
      formulas.length ? "The parents are in the order of the source's formula; that order does not say which parent bore the seed or the pollen." : null,
    ].filter((part): part is string => part !== null).join(" "),
  });
}

/** The nothotaxa whose formulas name the asked taxon as a parent: not "the hybrids of" it. */
function parentNothotaxaSections(raw: unknown): RecordsSection[] {
  if (raw === undefined || raw === null) return [];
  if (!isRecord(raw)) return [{ unreadable: true, kind: "parent_nothotaxa" }];
  // No list was built for the asked name: the backend's `resolution` says so (an older backend said it in `state`). Which kind of name it
  // was (a nothotaxon, a genus, text the list is not built for) is in the backend's statement only, so the page does not say it.
  if (raw.resolution === "NAME_NOT_OF_THE_SHAPE_THE_LIST_IS_BUILT_FOR" || raw.state === "LIST_NOT_BUILT_FOR_A_NOTHOTAXON") {
    const statements = statementsOf(raw.statements);
    if (statements === null) return [{ unreadable: true, kind: "parent_nothotaxa" }];
    return [{
      unreadable: false, kind: "parent_nothotaxa", state: null, review: null, citation: null,
      counts: "no list built for this name", items: [], statements,
      note: "No list of nothotaxa that name a taxon as a parent was built for the asked name. That is a limit of the list, not a finding.",
    }];
  }
  const list = all(raw.nothotaxa, (value) => {
    if (!isRecord(value)) return null;
    const before = optionalString(value.qualifier_before);
    const after = optionalString(value.qualifier_after);
    const written = optionalString(value.parent_as_written);
    const formula = optionalString(value.formula_as_written);
    const position = value.parent_position === undefined || value.parent_position === null ? null : count(value.parent_position);
    if (before === undefined || after === undefined || written === undefined || formula === undefined) return null;
    return item(str(value.nothotaxon), {
      detail: str(value.checklist_row_name),
      note: [
        formula !== null ? `formula as the source writes it: \u201c${formula}\u201d` : null,
        written !== null ? `the asked name is written there as \u201c${written}\u201d${position !== null ? ` (parent ${position} of the formula)` : ""}` : null,
        before !== null ? `the source writes before the formula: ${before}` : null,
        after !== null ? `the source writes after the formula: ${after}` : null,
        value.more_text_in_remark === true ? "The remark has further text that was not read." : null,
      ].filter((part): part is string => part !== null).join("\n") || null,
    });
  });
  const unmatched = raw.parent_entries_not_matched === undefined || raw.parent_entries_not_matched === null ? null : raw.parent_entries_not_matched;
  let entries: EvidenceItem[] | null = [];
  if (unmatched !== null) {
    entries = isRecord(unmatched) ? all(unmatched.entries, (value) => entryItem(value)) : all(unmatched, (value) => entryItem(value));
  }
  if (list === null || entries === null) return [{ unreadable: true, kind: "parent_nothotaxa" }];
  const offset = raw.offset === undefined || raw.offset === null ? 0 : count(raw.offset);
  const next = raw.next_offset === undefined || raw.next_offset === null ? null : count(raw.next_offset);
  const main = section("parent_nothotaxa", raw, {
    items: list,
    counts: list.length ? shownOf(raw.statements_shown, null, raw.statements_listed) : null,
    note: [
      "Nothotaxa whose checklist formula names this name as a parent, by its exact name. A match by name, not a verified identity. This is not the list of the hybrids of the taxon.",
      isRecord(raw.taxon) && raw.taxon.is_implied_species_concept === true ? "The asked name is held by the graph as an implied species concept, not as a taxon of the checklist." : null,
      raw.all_listed_statements_shown === false && next === null && !(count(raw.statements_shown) !== null && count(raw.statements_listed) !== null && (count(raw.statements_shown) ?? 0) < (count(raw.statements_listed) ?? 0))
        ? "Not every listed statement is shown here."
        : null,
      offset !== null && offset > 0 ? `This page starts at row ${offset + 1}.` : null,
      next !== null ? `The list continues: the next page starts at row ${next + 1}.` : null,
    ].filter((part): part is string => part !== null).join(" "),
  });
  const out: RecordsSection[] = main ? [main] : [];
  if (entries.length && main && !main.unreadable) {
    out.push({ unreadable: false, kind: "parent_entries_not_matched", state: null, review: null, citation: null, counts: `${entries.length} listed`, items: entries, statements: [], note: "Parent names the checklist writes that read like the asked name and were not matched to it. Separate statements, not added to the list." });
  }
  return out;
}

function entryItem(value: unknown): EvidenceItem | null {
  if (!isRecord(value)) return null;
  const n = count(value.statements);
  const reason = optionalString(value.reason);
  if (reason === undefined) return null;
  return item(str(value.label), { detail: n !== null ? `${n} formula${n === 1 ? "" : "s"}` : null, note: reasonText(reason) });
}

const KNOWN_EVIDENCE_KEYS = new Set([
  "distribution", "conservation", "synonymy", "synonym_resolution", "further_synonym_resolutions",
  "mycorrhiza", "host_pathogen", "relationships", "held_back", "not_retrieved", "publication", "area_taxa",
  "vernacular_names", "vernacular_lookup", "infrageneric_placement", "group_taxa", "remark_pollinator", "pollinator_taxa",
  "checklist_remark", "hybrid_formula", "parent_nothotaxa",
]);

function statementsOnlySection(kind: "mycorrhiza" | "host_pathogen", raw: unknown): RecordsSection | null {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw)) return { unreadable: true, kind };
  const statements = raw.statements;
  if (!Array.isArray(statements)) return { unreadable: true, kind };
  const items = all(statements, (value) => {
    if (!isRecord(value)) return null;
    const doi = value.doi;
    if (doi !== undefined && doi !== null && typeof doi !== "string") return null;
    if ("source_references" in value) {
      const refs = Array.isArray(value.source_references) && value.source_references.length === 0
        ? []
        : edgeReferences({ ...value, edge_ids: value.kg_edge_ids });
      if (refs === null) return null;
      return item(str(value.statement), { references: refs, detail: str(value.partner), state: str(value.class) });
    }
    return item(str(value.statement), { doi: str(doi), detail: str(value.partner), state: str(value.class) });
  });
  if (items === null) return { unreadable: true, kind };
  return { unreadable: false, kind, state: null, review: null, citation: null, counts: null, items, statements: [], note: null };
}

function sectionsOf(evidence: unknown, resolutionOnSubject: unknown): RecordsSection[] {
  const out: RecordsSection[] = [];
  const push = (built: RecordsSection | null) => { if (built) out.push(built); };
  if (evidence !== undefined && evidence !== null && !isRecord(evidence)) return [{ unreadable: true, kind: "relationships" }];
  const record = isRecord(evidence) ? evidence : {};
  push(distributionSection(record.distribution));
  push(conservationSection(record.conservation));
  push(synonymySection(record.synonymy));
  push(resolutionSection(record.synonym_resolution ?? resolutionOnSubject));
  const further = record.further_synonym_resolutions;
  if (further !== undefined && further !== null) {
    if (!Array.isArray(further)) out.push({ unreadable: true, kind: "synonym_resolution" });
    else for (const one of further) push(isRecord(one) ? resolutionSection(one) : { unreadable: true, kind: "synonym_resolution" });
  }
  push(publicationSection(record.publication));
  out.push(...areaSections(record.area_taxa));
  push(vernacularNamesSection(record.vernacular_names));
  push(vernacularLookupSection(record.vernacular_lookup));
  push(placementSection(record.infrageneric_placement));
  out.push(...groupSections(record.group_taxa));
  push(remarkPollinatorSection(record.remark_pollinator));
  push(pollinatorTaxaSection(record.pollinator_taxa));
  push(remarkTextSection(record.checklist_remark));
  push(hybridFormulaSection(record.hybrid_formula));
  out.push(...parentNothotaxaSections(record.parent_nothotaxa));
  push(statementsOnlySection("mycorrhiza", record.mycorrhiza));
  push(statementsOnlySection("host_pathogen", record.host_pathogen));
  out.push(...plainSections(record));
  // Any other part is one this page does not know: say so for that part only.
  for (const [key, value] of Object.entries(record)) {
    if (!KNOWN_EVIDENCE_KEYS.has(key) && value !== undefined && value !== null) out.push({ unreadable: true, kind: "unknown", name: key });
  }
  return out;
}

function subjectOf(raw: unknown, scope: SubjectScope, contextNote: string | null = null): EvidenceSubject {
  if (!isRecord(raw)) return { unreadable: true };
  const sentences = raw.reading === undefined ? [] : strictStrings(raw.reading);
  const also = raw.also_asked_as === undefined || raw.also_asked_as === null ? [] : strictStrings(raw.also_asked_as);
  if (sentences === null || also === null) return { unreadable: true };
  // A turn about no taxon is anchored on what it names: an area, a common name, a group or an insect name.
  const noSpecies = str(raw.species) === null;
  const area = isRecord(raw.area) ? raw.area : null;
  const group = isRecord(raw.group) ? raw.group : null;
  const pollinator = isRecord(raw.pollinator_name) ? raw.pollinator_name : null;
  const vernacular = isRecord(raw.vernacular_name) ? raw.vernacular_name : null;
  const areaLabel = area ? str(area.label) : null;
  const groupLabel = group ? str(group.label) : null;
  const pollinatorLabel = pollinator ? str(pollinator.label) : null;
  const vernacularLabel = vernacular ? str(vernacular.asked) : null;
  const anchorScope: SubjectScope | null = !noSpecies ? null : areaLabel !== null ? "area" : groupLabel !== null ? "group" : pollinatorLabel !== null ? "pollinator" : vernacularLabel !== null ? "vernacular" : null;
  const anchorLabel = areaLabel ?? groupLabel ?? pollinatorLabel ?? vernacularLabel;
  const anchor = area ?? group ?? pollinator;
  const node = raw.kg_node_id ?? (anchor ? anchor.kg_node_id : undefined);
  return {
    unreadable: false,
    scope: anchorScope ?? scope,
    // In a subtaxon entry `species` names the PARENT species and `name` the
    // subtaxon itself, so the subtaxon's own label must come from `name`.
    label: scope === "direct_subtaxon" ? str(raw.name) : str(raw.species) ?? str(raw.name) ?? anchorLabel,
    kgNodeId: typeof node === "number" && Number.isInteger(node) ? node : null,
    status: str(raw.status),
    sentences,
    askedAs: str(raw.asked_as),
    alsoAskedAs: also,
    explanation: str(raw.explanation),
    contextNote,
    sections: sectionsOf(raw.evidence, raw.synonym_resolution),
  };
}

function optionalStrings(value: unknown): { list: string[]; unreadable: boolean } {
  if (value === undefined || value === null) return { list: [], unreadable: false };
  const list = strictStrings(value);
  return list === null ? { list: [], unreadable: true } : { list, unreadable: false };
}

// A causal question can be unsupported even when visits were retrieved.
// Only carry a backend abstention bound to this same resolved subject.
function abstention(raw: Record<string, unknown>): string | null {
  const view = raw.reasoning;
  if (raw.status !== "available" || !isRecord(view) || view.schema !== "oc.calyx-reasoning-view.v1"
    || view.is_reviewed_conclusion !== false || !Array.isArray(view.identity) || view.identity.length !== 1
    || !Array.isArray(view.steps)) return null;
  const subject = view.identity[0];
  if (!isRecord(subject) || subject.resolution !== "RESOLVED" || !str(raw.canonical_key)
    || !str(raw.species) || !Number.isSafeInteger(raw.kg_node_id)
    || subject.canonical_key !== raw.canonical_key || subject.species !== raw.species
    || subject.kg_node_id !== raw.kg_node_id) return null;
  const last = view.steps[view.steps.length - 1];
  return isRecord(last) && last.label === "NOT_SUPPORTED" ? str(last.text) : null;
}

/** Read the structured parts of a block whose status and schema `readScientificEvidence` has already accepted. */
export function readStructuredEvidence(raw: unknown): StructuredEvidence | null {
  if (!isRecord(raw)) return null;
  const topics = optionalStrings(raw.topics);
  const noticesOnly = optionalStrings(raw.notices);
  const alsoAsked = optionalStrings(raw.also_asked);
  // A sentence that says part of the turn was not read must be visible; `also_asked` often repeats a notice.
  const notices = { list: [...noticesOnly.list, ...alsoAsked.list.filter((line) => !noticesOnly.list.includes(line))], unreadable: noticesOnly.unreadable || alsoAsked.unreadable };
  const limit = abstention(raw);
  if (limit && !notices.list.includes(limit)) notices.list.push(limit);
  const heldWithoutList = str(raw.held_without_list);
  const comparisonRaw = raw.comparison;
  let comparison: string[] = [];
  let comparisonUnreadable = false;
  if (comparisonRaw !== undefined && comparisonRaw !== null) {
    const lines = isRecord(comparisonRaw) ? optionalStrings(comparisonRaw.lines) : { list: [], unreadable: true };
    comparison = lines.list;
    comparisonUnreadable = lines.unreadable;
  }

  let subjects: EvidenceSubject[] = [];
  let isSubtaxonTurn = false;
  if (Array.isArray(raw.subjects) && raw.subjects.length) {
    subjects = raw.subjects.map((one) => subjectOf(one, "subject"));
  } else if (raw.subjects !== undefined && raw.subjects !== null && !Array.isArray(raw.subjects)) {
    subjects = [{ unreadable: true }];
  } else if (isRecord(raw.subtaxon)) {
    // A turn about a variety (or other subtaxon): its own records and the
    // species' records are two scopes and stay two separate subjects.
    isSubtaxonTurn = true;
    const note = str(raw.contextual_note);
    subjects = [subjectOf(raw.subtaxon, "direct_subtaxon")];
    if (raw.contextual !== undefined && raw.contextual !== null) subjects.push(subjectOf(raw.contextual, "contextual_parent_species", note));
  } else if (isRecord(raw.evidence)) {
    subjects = [subjectOf(raw, "subject")];
  } else if (isRecord(raw.vernacular_lookup)) {
    subjects = [subjectOf({ vernacular_name: { asked: raw.vernacular_name_asked }, evidence: { vernacular_lookup: raw.vernacular_lookup } }, "subject")];
  } else if (isRecord(raw.group_taxa)) {
    const written = groupWriting(raw.group_asked);
    subjects = [subjectOf({ group: { label: written ?? undefined }, evidence: { group_taxa: raw.group_taxa } }, "subject")];
  } else if (isRecord(raw.pollinator_taxa)) {
    subjects = [subjectOf({ pollinator_name: { label: raw.pollinator_name_asked }, evidence: { pollinator_taxa: raw.pollinator_taxa } }, "subject")];
  } else if (isRecord(raw.area_taxa)) {
    // An area name that was not found: the block carries the area part at the top level.
    subjects = [subjectOf({ area: { label: raw.area_asked }, evidence: { area_taxa: raw.area_taxa } }, "subject")];
  }
  return {
    topics: topics.list,
    topicsUnreadable: topics.unreadable,
    subjects,
    comparison,
    comparisonUnreadable,
    notices: notices.list,
    noticesUnreadable: notices.unreadable,
    heldWithoutList,
    isSubtaxonTurn,
  };
}
