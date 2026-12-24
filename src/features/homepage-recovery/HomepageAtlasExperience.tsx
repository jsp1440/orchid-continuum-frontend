import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDailyGenus } from '@/lib/dailyGenusContext';
import { featuredTaxonAtlasHref, featuredTaxonAtlasNextHref } from '@/lib/featuredTaxonNavigation';
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion';
import { fetchAtlasGenusSample, type AtlasOccurrencePoint } from '@/lib/orchidContinuum';
import AtlasMiniMap from '@/components/orchid/AtlasMiniMap';
const AtlasGlobe = lazy(() => import('@/features/atlas-next/AtlasGlobe'));
const globeRecordColor = '#d4b34a';
const mapRecordColor = '#c9a24a';
const selectedRecordColor = '#ffffff';
class GlobeBoundary extends Component<{ children: ReactNode; onUnavailable: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onUnavailable(); }
  render() { return this.state.failed ? <p className="recovery-globe-fallback" role="status">This device could not display the globe. Use the 2D map or record list.</p> : this.props.children; }
}
export default function HomepageAtlasExperience() {
  const { genus } = useDailyGenus();
  const reduced = usePrefersReducedMotion();
  const [view, setView] = useState<{
    genus: string;
    points: AtlasOccurrencePoint[];
    status: 'loading' | 'available' | 'unavailable';
    more?: boolean;
    scanned?: number;
  }>({ genus, points: [], status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [globeUnavailable, setGlobeUnavailable] = useState(false);
  const [mode, setMode] = useState<'globe' | 'map'>('globe');
  const [rotate, setRotate] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setView({ genus, points: [], status: 'loading' });
    setSelected(null);
    const unavailable = () => {
      if (!controller.signal.aborted) setView({ genus, points: [], status: 'unavailable' });
    };
    void fetchAtlasGenusSample(genus, controller.signal).then(sample => {
      if (controller.signal.aborted) return;
      if (sample) setView({ genus, ...sample, status: 'available' });
      else unavailable();
    }).catch(unavailable);
    return () => controller.abort();
  }, [genus, attempt]);
  const points = view.genus === genus ? view.points : [];
  // The section heading can enter the viewport while the visitor is still
  // studying photographs. Only initialize WebGL when the map itself is visible.
  const surface = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const hasPoints = points.length > 0;
  useEffect(() => {
    const target = surface.current;
    if (!target) {
      setVisible(false);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasPoints]);
  const status = view.genus === genus ? view.status : 'loading';
  let summary = 'Loading occurrence records…';
  if (status === 'unavailable') summary = 'The public Atlas could not load occurrence records.';
  if (status === 'available') {
    if (points.length) summary = `${points.length} mapped ${points.length === 1 ? 'record' : 'records'} in this sample.`;
    else if (view.scanned) summary = 'This page contained no displayable public locations for this genus.';
    else summary = 'The public Atlas returned no mapped records for this genus.';
    if (view.more) summary += ' Open the Atlas workspace to check the next page.';
  }
  const point = points.find(item => item.id === selected);
  const href = featuredTaxonAtlasHref(genus);
  return <section className="recovery-atlas" id="living-atlas" aria-labelledby="atlas-heading"><div className="recovery-width">
    <div className="recovery-section-heading"><div><p className="recovery-kicker">Follow the same genus into the world</p><h2 id="atlas-heading">The Living Atlas</h2></div><Link to={href}>Open the Atlas workspace ↗</Link></div>
    <div className={points.length ? "recovery-atlas-layout" : undefined}>{points.length > 0 && <div className="recovery-atlas-instrument">
      <div className="recovery-controls" role="group" aria-label="Atlas view"><button aria-pressed={mode === 'globe'} onClick={() => setMode('globe')}>Globe</button><button aria-pressed={mode === 'map'} onClick={() => setMode('map')}>2D map</button>
        {mode === 'globe' && !globeUnavailable && <button disabled={reduced} aria-pressed={rotate && !reduced} onClick={() => setRotate(value => !value)}>{rotate && !reduced ? 'Stop rotation' : 'Rotate globe'}</button>}</div>
      <div ref={surface} className="recovery-map-surface">{mode === 'globe' ? globeUnavailable ? <p className="recovery-globe-fallback" role="status">This device could not display the globe. Use the 2D map or record list.</p> : visible ? <GlobeBoundary onUnavailable={() => setGlobeUnavailable(true)}><Suspense fallback={<p className="recovery-globe-fallback">Preparing the globe…</p>}>
        <AtlasGlobe marks={points.map(item => ({ id: item.id, lat: item.lat, lng: item.lng, radius: 0.6, color: item.id === selected ? selectedRecordColor : globeRecordColor }))}
          focus={point ? { lat: point.lat, lng: point.lng, distance: 230 } : null} autoRotate={rotate && !reduced} onSelect={setSelected} onUnavailable={() => setGlobeUnavailable(true)} />
      </Suspense></GlobeBoundary> : null : <AtlasMiniMap points={points} pointColor={mapRecordColor} title={`${genus} · returned occurrence records`} atlasHref={href} cap={500} />}</div>
    </div>}<div className="recovery-atlas-story"><h3>Where has <i>{genus}</i> been recorded?</h3>
      <p role="status">{summary}</p>
      {status === 'unavailable' && <button onClick={() => setAttempt(value => value + 1)}>Retry occurrence records</button>}
      {points.length > 0 && <>
        <p className="recovery-note">{mode === 'map' ? 'Drag to pan and pinch to zoom. ' : !globeUnavailable && 'Drag to rotate, pinch to zoom, or tap a record. '}Locations are generalized to protect sensitive sites and reflect uncertainty.</p>
        {(mode === 'map' || !globeUnavailable) && <ul aria-label="Map legend" className="recovery-map-legend">
          <li><span aria-hidden="true" style={{ backgroundColor: mode === 'map' ? mapRecordColor : globeRecordColor }} />Recorded occurrence</li>
          {mode === 'globe' && point && <li><span aria-hidden="true" style={{ backgroundColor: selectedRecordColor }} />Selected occurrence</li>}
        </ul>}
      </>}
      {points.length > 0 && <label className="recovery-record-picker">Inspect a returned record<select aria-label="Select occurrence record" value={selected || ''} onChange={event => setSelected(event.target.value || null)}><option value="">Choose a record</option>{points.map((item, index) => <option key={`${item.id}-${index}`} value={item.id}>{index + 1}. {item.canonicalName} · {item.country || 'Country not supplied'}</option>)}</select></label>}
      {point && <p role="status"><i>{point.canonicalName}</i> · {point.country || 'Country not supplied'} · Occurrence service record {point.id}.</p>}
      <Link to={featuredTaxonAtlasNextHref(genus)}>Explore {genus} in Atlas Next ↗</Link>
    </div></div>
  </div></section>;
}
