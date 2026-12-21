import type { GenusMediaItem } from '@/lib/genusMediaResolver';

/**
 * Reader for `oc.featured-genus.selection.v1` (contract version 1.0.0).
 *
 * Status when this was written: the contract is a backend draft whose producer is
 * not mounted on a route, so nothing in the app calls a server for it yet. This
 * reader exists so the exhibit's one adapter (`featuredPhotoPages.ts`) can take the
 * server's answer the day a route serves it, without changing the hook or component.
 *
 * It fails closed. A payload that is not exactly this contract, or a hero without
 * its source and licence, yields `unavailable` (the contract's rule: keep the last
 * valid frame). A tile that cannot be shown with its credit becomes an empty
 * position; no species is moved, repeated or reordered to fill it.
 */
export const FEATURED_SELECTION_SCHEMA = 'oc.featured-genus.selection.v1';
export const FEATURED_SELECTION_VERSION = '1.0.0';

export type FeaturedSelectionTile = {
  position: number;
  /** `taxon:<id>`, exactly as the server gave it. */
  acceptedTaxonRef: string;
  /** `calyx:<id>` and the dossier path, exactly as the server gave them. */
  dossier: { ref: string; name: string; path: string };
  identification: { verification: 'source_name' | 'identified_by_grower'; label: string | null; expertVerified: boolean };
  media: GenusMediaItem;
};
export type FeaturedSelectionFrame =
  | { state: 'unavailable' }
  | {
      state: 'ready';
      genus: string;
      slotSeconds: number;
      slotEndsEpochSeconds: number;
      windowEndsEpochSeconds: number;
      hero: FeaturedSelectionTile;
      /** Always nine positions; null is an empty position, not an error. */
      tiles: (FeaturedSelectionTile | null)[];
      next: { genus: string | null; prefetchDue: boolean; prefetchReady: boolean };
    };

const UNAVAILABLE: FeaturedSelectionFrame = { state: 'unavailable' };
const GENUS = /^[A-Z][A-Za-z-]+$/;
const TAXON_REF = /^taxon:[1-9][0-9]{0,18}$/;
const DOSSIER_REF = /^calyx:[1-9][0-9]{0,18}$/;
const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);
const positiveInteger = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;

function readTile(value: unknown, genus: string, role: 'hero' | 'tile'): FeaturedSelectionTile | null {
  const tile = record(value), dossier = record(tile?.dossier), photo = record(tile?.photo);
  const identification = record(photo?.identification);
  const name = text(tile?.scientific_name), ref = text(tile?.accepted_taxon_ref);
  const dossierRef = text(dossier?.ref), dossierName = text(dossier?.name), path = text(dossier?.path);
  const mediaId = text(photo?.media_id), imageUrl = text(photo?.image_url);
  const licence = text(photo?.license), source = text(photo?.source_name);
  const verification = identification?.verification;
  if (!tile || tile.role !== role || !Number.isInteger(tile.position) || !name || !ref || !TAXON_REF.test(ref) ||
      !dossierRef || !DOSSIER_REF.test(dossierRef) || !dossierName || !path ||
      !path.startsWith(`/api/platform/species/${dossierRef}/dossier?name=`) ||
      !mediaId || !imageUrl || !/^https?:\/\//.test(imageUrl) || !licence || !source ||
      (verification !== 'source_name' && verification !== 'identified_by_grower') ||
      typeof identification?.expert_verified !== 'boolean') return null;
  return {
    position: tile.position as number, acceptedTaxonRef: ref,
    dossier: { ref: dossierRef, name: dossierName, path },
    identification: { verification, label: text(identification.verification_label), expertVerified: identification.expert_verified },
    media: {
      genus, scientific_name: name, taxon_id: null, media_id: mediaId, image_url: imageUrl, thumbnail_url: imageUrl,
      media_kind: 'photograph', quality_score: null, source_name: source, source_record_url: null,
      attribution: text(photo?.attribution), license: licence, licence_name: text(photo?.licence_name),
      licence_url: text(photo?.licence_url),
    },
  };
}

export function readFeaturedSelection(payload: unknown): FeaturedSelectionFrame {
  const data = record(payload), policy = record(data?.policy), window = record(data?.window);
  const genus = record(data?.genus), rotation = record(data?.rotation), next = record(data?.next);
  const prefetch = record(next?.prefetch);
  if (!data || data.schema !== FEATURED_SELECTION_SCHEMA || data.contract_version !== FEATURED_SELECTION_VERSION ||
      data.is_scientific_evidence !== false || data.display_state !== 'ready' || !policy || !window || !genus ||
      !rotation || !next || !prefetch) return UNAVAILABLE;
  const name = text(genus.name);
  const tiles = rotation.tiles;
  if (!name || !GENUS.test(name) || !positiveInteger(policy.slot_seconds) || policy.positions !== 10 ||
      !positiveInteger(rotation.slot_ends_epoch_seconds) || !positiveInteger(window.ends_epoch_seconds) ||
      !Array.isArray(tiles) || tiles.length !== 9 ||
      typeof prefetch.due !== 'boolean' || typeof prefetch.ready !== 'boolean') return UNAVAILABLE;
  const hero = readTile(rotation.hero, name, 'hero');
  if (!hero) return UNAVAILABLE;
  const nextGenus = text(next.genus);
  return {
    state: 'ready', genus: name, slotSeconds: policy.slot_seconds,
    slotEndsEpochSeconds: rotation.slot_ends_epoch_seconds, windowEndsEpochSeconds: window.ends_epoch_seconds,
    hero, tiles: tiles.map(tile => (tile === null ? null : readTile(tile, name, 'tile'))),
    next: { genus: nextGenus && GENUS.test(nextGenus) ? nextGenus : null, prefetchDue: prefetch.due, prefetchReady: prefetch.ready && Boolean(nextGenus) },
  };
}
