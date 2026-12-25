import { featuredSpecies, featuredSpeciesLabel } from './featuredSpecies';
import type { GenusMediaItem } from '@/lib/genusMediaResolver';
import { useFeaturedPhotoPages } from './useFeaturedPhotoPages';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDailyGenus } from '@/lib/dailyGenusContext';
import { featuredTaxonCalyxHref, featuredTaxonGenusProfileHref, featuredTaxonMatrixHref } from '@/lib/featuredTaxonNavigation';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { speciesPageHrefForMedia } from '@/lib/speciesDossier';
import JourneyState from '@/components/journey/JourneyState';
import { journeyStateForFailure } from '@/components/journey/journeyStates';
import '@/components/journey/journey-state.css';
import { featuredRotation, FEATURED_WINDOW_SIZE } from './featuredPhotoPages';
import { useRotationSchedule } from './useRotationSchedule';

function PhotoCredit({ item }: { item: GenusMediaItem }) {
  const label = item.licence_name?.trim() || item.license;
  const url = (item.licence_url || item.license)?.trim()
    .match(/^https?:\/\/creativecommons\.org\/(?:licenses|publicdomain)\/[a-z-]+\/\d+(?:\.\d+)*(?:\/[a-z-]+)?\/?$/i)?.[0]
    .replace(/^http:/i, 'https:');
  return <>{item.attribution?.trim() || 'Photographer not supplied'} · {item.source_name} · {url
    ? <a href={url} target="_blank" rel="noopener noreferrer license">{label}</a> : label}</>;
}

export default function FeaturedGenusExperience() {
  const daily = useDailyGenus();
  return <GenusGallery key={daily.genus} {...daily} />;
}

function GenusGallery({ genus, continuum, continuumStatus }: ReturnType<typeof useDailyGenus>) {
  const reduced = usePrefersReducedMotion();
  const section = useRef<HTMLElement>(null);
  const [selection, setSelection] = useState<{ name: string | null; index: number }>({ name: null, index: 0 });
  const [pendingNext, setPendingNext] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const fallback = useMemo(() => featuredSpecies(continuum?.genus === genus ? continuum.media.items : [], genus), [continuum, genus]);
  const pages = useFeaturedPhotoPages(genus, fallback, visible, selection, failed);
  const { items, index, extend, canWrap, canSearch } = pages;
  const selectIndex = useCallback((next: number) => {
    const photo = items[next];
    if (photo) setSelection({ name: featuredSpeciesLabel(photo.scientific_name).toLowerCase(), index: next });
  }, [items]);
  const active = items[index];
  const choose = (next: number) => {
    setPaused(true);
    extend();
    setPendingNext(false);
    if (next >= 0 && next < items.length) selectIndex(next);
    else if (items.length && (next < 0 || canWrap)) selectIndex((next + items.length) % items.length);
    else if (next >= items.length) setPendingNext(true);
  };
  useEffect(() => {
    if (!pendingNext) return;
    if (index + 1 < items.length) {
      selectIndex(index + 1);
      setPendingNext(false);
    } else if (canWrap && items.length) {
      selectIndex(0);
      setPendingNext(false);
    }
  }, [pendingNext, items.length, index, selectIndex, canWrap]);
  useEffect(() => {
    // Visible when a quarter of the exhibit is on screen, or the exhibit fills a quarter of the
    // screen. On a phone the exhibit is taller than the viewport, so its own ratio alone sits
    // close to the threshold and flips while the layout settles, restarting the dwell each time.
    const observer = new IntersectionObserver(([entry]) => {
      const viewport = entry.rootBounds?.height ?? window.innerHeight;
      setVisible(entry.isIntersecting && ((entry.intersectionRatio ?? 1) >= 0.25
        || (entry.intersectionRect?.height ?? 0) >= viewport * 0.25));
    }, { threshold: Array.from({ length: 21 }, (_, step) => step / 20) });
    if (section.current) observer.observe(section.current);
    return () => observer.disconnect();
  }, []);
  const rotation = featuredRotation();
  const rotating = !(paused || hovered || focused || reduced || !visible || (!items.length && !canSearch));
  useRotationSchedule(rotating, rotation.intervalMs, () => {
    extend();
    if (!items.length) return;
    if (index + 1 < items.length) selectIndex(index + 1);
    else if (canWrap) selectIndex(0);
    else setPendingNext(true);
  });
  // Warm the photograph that enters the window on the next advance. One that
  // cannot be loaded is dropped before it is ever shown with a credit.
  const upcomingUrl = pages.upcoming?.image_url ?? null;
  useEffect(() => {
    if (!upcomingUrl || !visible || document.hidden) return;
    const image = new Image();
    image.onerror = () => setFailed(previous => previous.includes(upcomingUrl) ? previous : [...previous, upcomingUrl]);
    image.src = upcomingUrl;
    return () => { image.onerror = null; };
  }, [upcomingUrl, visible]);
  const genusRecord = { label: `Read the ${genus} record`, to: featuredTaxonGenusProfileHref(genus) };
  const tileCount = FEATURED_WINDOW_SIZE - 1;
  const tiles = items.slice(index + 1, index + FEATURED_WINDOW_SIZE);
  if (canWrap && tiles.length < tileCount) tiles.push(...items.slice(0, Math.min(index, tileCount - tiles.length)));
  return <section ref={section} id="featured-genus" className="recovery-feature recovery-width" aria-labelledby="featured-heading"
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocusCapture={() => setFocused(true)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setFocused(false); }}>
    <div className="recovery-section-heading"><div><p className="recovery-kicker">A living introduction · Featured Genus</p>
      <h2 id="featured-heading"><i>{genus}</i></h2></div><span className="recovery-note">A new genus every 12 hours · Stay and study</span></div>
    {active && <div className="recovery-exhibit">
      <figure className="recovery-hero-photo" data-uncropped={active.unmodified_only !== false}>
        <Link className="recovery-photo-link" to={speciesPageHrefForMedia(active.scientific_name, active.taxon_id)} aria-label={`Open dossier for pictured ${active.scientific_name}`}><img key={active.image_url} src={active.image_url} alt={active.scientific_name}
          onError={() => setFailed(previous => [...previous, active.image_url])} /></Link>
        <figcaption><h3><i>{featuredSpeciesLabel(active.scientific_name)}</i></h3>
          <p><PhotoCredit item={active} /></p>
          {active.share_alike_notice === true && <p>ShareAlike applies to adaptations of this photograph.</p>}
          <div className="recovery-photo-links">
            <Link to={speciesPageHrefForMedia(active.scientific_name, active.taxon_id)} aria-label={`Species dossier for ${active.scientific_name}`}>Species dossier</Link>
            {active.source_record_url && /^https?:\/\//i.test(active.source_record_url) && <a href={active.source_record_url} target="_blank" rel="noreferrer">Original source record ↗</a>}
          </div>
        </figcaption>
      </figure>
      <div className="recovery-study"><p className="recovery-kicker">One genus, many forms</p>
        <p>Open a photograph for its species dossier, or select a name to study the species here.</p>
        <div className="recovery-species-grid" role="group" aria-label={`${genus} species photographs`}>
          {tiles.map((item) => <div key={item.media_id + item.image_url}>
            <Link className="recovery-tile-photo" to={speciesPageHrefForMedia(item.scientific_name, item.taxon_id)} aria-label={`Open dossier for ${item.scientific_name}`}>
              <img src={item.image_url} alt="" loading="lazy" data-uncropped={item.unmodified_only !== false} onError={() => setFailed(previous => [...previous, item.image_url])} />
            </Link>
            <button type="button" aria-label={`Study ${featuredSpeciesLabel(item.scientific_name)}`} onClick={() => choose(items.indexOf(item))}>
              <i>{featuredSpeciesLabel(item.scientific_name).split(' ').slice(1).join(' ')}</i>
            </button>
            <small><PhotoCredit item={item} /></small>
          </div>)}
        </div>
        {canWrap && items.length > 0 && items.length < FEATURED_WINDOW_SIZE && <p className="recovery-note">{items.length} displayable photographs available in this selection.</p>}
        <div className="recovery-controls"><button disabled={items.length < 2} onClick={() => choose(index - 1)} aria-label="Previous species">←</button>
          <button disabled={items.length < 2 && !canSearch} onClick={() => setPaused(value => !value)}>{paused || reduced ? 'Study mode' : 'Pause rotation'}</button>
          <button disabled={!items.length || pendingNext || (items.length === 1 && canWrap)} onClick={() => choose(index + 1)} aria-label="Next species">→</button>
          <span>{index + 1} / {items.length} loaded</span></div>
        <p className="recovery-note">{reduced ? 'Automatic rotation is off for reduced motion.' : paused ? `Paused for study. Select Study mode to resume the ${Math.round(rotation.intervalMs / 1000)}-second rotation.` : 'Rotation pauses while you read, focus a control, or leave this section.'}</p>
      </div>
    </div>}
    {/* Absence is only stated after a photograph page has actually been read. */}
    {!active && !pages.unavailable && (pages.loading || continuumStatus === 'loading' || !pages.read
      ? <JourneyState kind="loading" detail="Finding source-licensed photographs…" />
      : canSearch ? <p role="status">More photo pages to search.</p>
      : <JourneyState kind="absent" detail={`No displayable photographs returned for ${genus}.`}
          actions={[genusRecord, { label: 'Check again', onClick: pages.retry }]} />)}
    {pages.unavailable && <JourneyState kind={journeyStateForFailure(pages.errorStatus)}
      detail={active ? 'Additional species photographs are unavailable.' : 'The photo collection could not be loaded.'}
      actions={[{ label: 'Retry photographs', onClick: pages.retry }, genusRecord]} />}
    {canSearch && <button onClick={extend}>Continue searching for photographs</button>}
    <div className="recovery-connected"><Link to={featuredTaxonGenusProfileHref(genus)}>Read the {genus} record ↗</Link>
      <Link to={featuredTaxonMatrixHref(genus)}>Inspect the evidence relationships ↗</Link>
      <Link to={featuredTaxonCalyxHref(genus)}>Explore with Calyx ↗</Link></div>
  </section>;
}
