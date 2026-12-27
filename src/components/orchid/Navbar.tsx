import React, { useState, useEffect, useRef } from 'react';
import { Menu, X, ChevronDown, ExternalLink, Gauge, User as UserIcon, LogOut, LogIn } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import AuthModal from '@/components/auth/AuthModal';
import { atlasWorkspaceCalyxHref, atlasWorkspaceResearchHref, atlasWorkspaceSpeciesHref } from '@/lib/featuredTaxonNavigation';
import FavoritesMenu from './FavoritesMenu';
import { MISSION_CONTROL_SIGN_IN } from '@/lib/missionControlHandoff';

/**
 * Botanical-journal navigation for the Orchid Continuum platform shell.
 *
 * Light cream bar with a forest-green wordmark, IBM Plex Mono nav labels,
 * a grouped megamenu for the audience-aware hubs, and an auth-aware
 * Sign In / account menu on the right.
 */

type Linkish = {
  label: string;
  route?: string;
  href?: string;
  external?: boolean;
  description?: string;
};

const PRIMARY: Linkish[] = [
  { label: 'Home',         route: '/' },
  { label: 'Conservatory', route: '/conservatory' },
  { label: 'Atlas',        route: '/atlas' },
  { label: 'Species',      route: '/species' },
  { label: 'CALYX',        route: '/calyx' },
  { label: 'Education',    route: '/education' },
  { label: 'OASIS',        route: '/oacs' },
  { label: 'About',        route: '/about' },
];

interface MoreGroup { title: string; items: Linkish[] }

const MORE_GROUPS: MoreGroup[] = [
  {
    title: 'Communities',
    items: [
      { label: 'Ecosystems',       route: '/ecosystems',   description: 'Seven communities of practice' },
      { label: 'Conservation Hub', route: '/conservation', description: 'Organisations & project workspaces' },
      { label: 'Orchid Societies', route: '/societies',    description: 'Local chapters & member tools' },
      { label: 'Orchids on screen', route: '/culture/orchids-on-screen', description: 'What a century of film made of them' },
    ],
  },
  {
    title: 'Learning',
    items: [
      {
        label: 'Orchid Continuum University',
        route: '/university',
        description: 'Open educational pathways on the knowledge graph',
      },
      { label: 'Classroom',           route: '/classroom',  description: 'Teacher dashboards' },
      { label: 'Judging practice',    route: '/education/judging-practice', description: 'Score a rubric sheet criterion by criterion' },
      { label: 'Glossary & Physiology', route: '/education', description: 'BloomBot · glossary · physiology' },
    ],
  },
  {
    title: 'Research & support',
    items: [
      { label: 'Research Center', route: '/research',     description: 'Queries · traits · networks' },
      { label: 'Partners',        route: '/partners',     description: 'Advisors & institutions' },
      { label: 'Get Involved',    route: '/get-involved', description: 'Volunteer · donate · join' },
    ],
  },
];

const ALL_SECONDARY: Linkish[] = MORE_GROUPS.flatMap(g => g.items);

interface NavbarProps {
  /** Pixels to push the fixed header down (e.g. for the status banner). */
  topOffset?: number;
}

const Navbar: React.FC<NavbarProps> = ({ topOffset = 0 }) => {
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signOut } = useAuth();
  const accountRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  const atlasGenus = (() => {
    if (!(location.pathname === '/atlas' || location.pathname.startsWith('/atlas/'))) return null;
    const values = (new URLSearchParams(location.search).get('genera') ?? '')
      .split('|')
      .map((value) => value.trim())
      .filter(Boolean);
    return values.length === 1 ? values[0] : null;
  })();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!accountOpen) return;
    const onClick = (e: MouseEvent) => {
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) setAccountOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [accountOpen]);

  // On a touch screen there is no pointer leaving the menu, so the More menu
  // also closes on a tap anywhere outside it, and on Escape for a keyboard.
  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (e: PointerEvent | MouseEvent | TouchEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMoreOpen(false);
      moreButtonRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  const go = (l: Linkish) => {
    if (l.external && l.href) window.open(l.href, '_blank', 'noopener,noreferrer');
    else if (l.route === '/species' && atlasGenus) navigate(atlasWorkspaceSpeciesHref(atlasGenus));
    else if (l.route === '/calyx' && atlasGenus) navigate(atlasWorkspaceCalyxHref(atlasGenus));
    else if (l.route === '/research' && atlasGenus) navigate(atlasWorkspaceResearchHref(atlasGenus));
    else if (l.route) navigate(l.route);
    setOpen(false);
    setMoreOpen(false);
  };

  const isActive = (l: Linkish) => {
    if (l.external || !l.route) return false;
    if (l.route === '/') return location.pathname === '/';
    return location.pathname.startsWith(l.route);
  };

  const anySecondaryActive = ALL_SECONDARY.some(s => isActive(s));
  const displayName = (user?.user_metadata && (user.user_metadata as Record<string, unknown>).display_name as string | undefined) || user?.email?.split('@')[0] || 'Member';

  return (
    <>
      <header style={{ top: topOffset }} className={'text-ink fixed left-0 right-0 z-50 transition-colors duration-300 ' + (scrolled ? 'bg-[#faf7f2]/95 backdrop-blur-md border-b border-quiet shadow-[0_4px_24px_-12px_rgba(28,26,23,0.12)]' : 'bg-[#faf7f2]/80 backdrop-blur-sm border-b border-transparent')}>
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-6">
          <Link to="/" className="flex items-center gap-3 shrink-0 group" onClick={() => setOpen(false)}>
            <Monogram />
            <span className="font-display text-[1.15rem] tracking-wide text-ink group-hover:text-forest transition-colors">Orchid <span className="italic text-forest">Continuum</span></span>
          </Link>
          <nav className="hidden xl:flex items-center gap-6">
            {PRIMARY.map(l => {
              const active = isActive(l);
              const baseCls = 'font-mono text-[11px] tracking-[0.18em] uppercase transition-colors whitespace-nowrap inline-flex items-center gap-1 ' + (active ? 'text-forest' : 'text-charcoal/70 hover:text-forest');
              if (l.external && l.href) return <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={baseCls}>{l.label}<ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" /></a>;
              return <button key={l.route} onClick={() => go(l)} className={baseCls}>{l.label}</button>;
            })}
            <div ref={moreRef} className="relative" onPointerEnter={e => { if (e.pointerType === 'mouse') setMoreOpen(true); }} onPointerLeave={e => { if (e.pointerType === 'mouse') setMoreOpen(false); }}>
              <button ref={moreButtonRef} type="button" aria-haspopup="true" aria-expanded={moreOpen} onClick={() => setMoreOpen(o => !o)} className={'inline-flex items-center gap-1 font-mono text-[11px] tracking-[0.18em] uppercase transition-colors ' + (anySecondaryActive ? 'text-forest' : 'text-charcoal/70 hover:text-forest')}>More<ChevronDown className={'h-3 w-3 transition-transform ' + (moreOpen ? 'rotate-180' : '')} /></button>
              {moreOpen && <div className="absolute top-full right-0 mt-3 w-[640px] max-w-[calc(100vw-3rem)] rounded-sm border border-quiet bg-warm-white shadow-[0_24px_60px_-24px_rgba(28,26,23,0.25)] p-6"><div className="grid grid-cols-3 gap-6">{MORE_GROUPS.map(g => <div key={g.title}><div className="font-mono text-[10px] tracking-[0.25em] uppercase text-gold mb-3">{g.title}</div><ul className="space-y-1">{g.items.map(it => <li key={it.route}><button onClick={() => go(it)} className={'block w-full text-left rounded-sm px-3 py-2 transition-colors ' + (isActive(it) ? 'bg-[#f5f0e8] text-forest' : 'text-ink hover:bg-[#f5f0e8] hover:text-forest')}><div className="font-display text-[15px]">{it.label}</div>{it.description && <div className="font-body text-[12px] text-charcoal/70 mt-0.5 leading-snug">{it.description}</div>}</button></li>)}</ul></div>)}</div></div>}
            </div>
            <FavoritesMenu />
            {user ? <div className="relative" ref={accountRef}><button type="button" aria-label="Account menu" data-testid="account-menu" onClick={() => setAccountOpen(o => !o)} className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.18em] uppercase text-charcoal/75 hover:text-forest transition-colors"><span className="h-7 w-7 rounded-full bg-[#1f3d2b] text-[#faf7f2] inline-flex items-center justify-center font-display text-[13px]">{displayName.charAt(0).toUpperCase()}</span><span className="hidden xl:inline max-w-[120px] truncate">{displayName}</span><ChevronDown className={'h-3 w-3 transition-transform ' + (accountOpen ? 'rotate-180' : '')} /></button>{accountOpen && <div className="absolute top-full right-0 mt-3 w-56 rounded-sm border border-quiet bg-warm-white shadow-[0_24px_60px_-24px_rgba(28,26,23,0.25)] py-2"><div className="px-4 py-2 border-b border-quiet"><div className="font-display text-[14px] text-ink truncate">{displayName}</div><div className="font-mono text-[10px] tracking-[0.12em] text-charcoal/60 truncate">{user.email}</div></div><button onClick={() => { setAccountOpen(false); navigate('/account'); }} className="w-full text-left px-4 py-2 font-body text-[14px] text-ink hover:bg-[#f5f0e8] hover:text-forest inline-flex items-center gap-2"><UserIcon className="h-3.5 w-3.5" /> My account</button><button onClick={() => { setAccountOpen(false); navigate('/conservatory'); }} className="w-full text-left px-4 py-2 font-body text-[14px] text-ink hover:bg-[#f5f0e8] hover:text-forest">My conservatory</button><div className="mt-1 border-t border-quiet pt-1"><a href={MISSION_CONTROL_SIGN_IN} referrerPolicy="no-referrer" rel="noreferrer" onClick={() => setAccountOpen(false)} className="w-full text-left px-4 py-2 font-body text-[14px] text-ink hover:bg-[#f5f0e8] hover:text-forest inline-flex items-center gap-2" data-testid="account-mission-control"><Gauge className="h-3.5 w-3.5" /> Mission Control</a><div className="px-4 pb-1 font-mono text-[9px] tracking-[0.14em] uppercase text-charcoal/45">Control panel authorization required</div></div><button data-testid="account-sign-out" onClick={async () => { setAccountOpen(false); await signOut(); navigate('/'); }} className="w-full text-left px-4 py-2 font-body text-[14px] text-[#7a2a28] hover:bg-[#fdf3f2] inline-flex items-center gap-2"><LogOut className="h-3.5 w-3.5" /> Sign out</button></div>}</div> : <button onClick={() => setAuthOpen(true)} className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.18em] uppercase text-charcoal/75 hover:text-forest transition-colors"><LogIn className="h-3.5 w-3.5" /> Sign in</button>}
            <button onClick={() => navigate('/get-involved')} className="font-mono text-[11px] tracking-[0.18em] uppercase px-4 py-2 rounded-full bg-[#1f3d2b] text-[#faf7f2] hover:bg-[#14281c] transition-colors whitespace-nowrap">Join</button>
          </nav>
          <div className="flex items-center gap-4 xl:hidden"><FavoritesMenu /><button onClick={() => setOpen(!open)} className="text-ink" aria-label="Toggle navigation">{open ? <X /> : <Menu />}</button></div>
        </div>
        {open && <div className="xl:hidden bg-cream border-t border-quiet max-h-[calc(100vh-4rem)] overflow-y-auto"><div className="px-6 py-5 flex flex-col gap-1">{user ? <div className="mb-3 pb-3 border-b border-quiet flex items-center gap-3"><span className="h-9 w-9 rounded-full bg-[#1f3d2b] text-[#faf7f2] inline-flex items-center justify-center font-display text-[15px]">{displayName.charAt(0).toUpperCase()}</span><div className="flex-1 min-w-0"><div className="font-display text-[15px] text-ink truncate">{displayName}</div><div className="font-mono text-[10px] tracking-[0.12em] text-charcoal/60 truncate">{user.email}</div></div><button onClick={() => { setOpen(false); navigate('/account'); }} className="font-mono text-[10px] tracking-[0.2em] uppercase text-forest">Account</button><a href={MISSION_CONTROL_SIGN_IN} referrerPolicy="no-referrer" rel="noreferrer" onClick={() => setOpen(false)} className="ml-3 font-mono text-[10px] tracking-[0.2em] uppercase text-forest" data-testid="account-mission-control-mobile">Mission</a></div> : <button onClick={() => { setOpen(false); setAuthOpen(true); }} className="mb-2 inline-flex items-center justify-center gap-2 py-2.5 rounded-sm border border-forest/30 bg-warm-white text-forest font-mono text-[11px] tracking-[0.2em] uppercase"><LogIn className="h-3.5 w-3.5" /> Sign in</button>}{PRIMARY.map(l => <button key={l.route} onClick={() => go(l)} className={'text-left py-2.5 font-mono text-[11px] tracking-[0.2em] uppercase transition-colors ' + (isActive(l) ? 'text-forest' : 'text-charcoal/75 hover:text-forest')}>{l.label}</button>)}{MORE_GROUPS.map(g => <div key={g.title} className="mt-4"><div className="font-mono text-[10px] tracking-[0.25em] uppercase text-gold mb-2">{g.title}</div>{g.items.map(it => <button key={it.route} onClick={() => go(it)} className={'block w-full text-left py-2 font-display text-[15px] transition-colors ' + (isActive(it) ? 'text-forest' : 'text-ink hover:text-forest')}>{it.label}</button>)}</div>)}{user && <button data-testid="account-sign-out-mobile" onClick={async () => { setOpen(false); await signOut(); navigate('/'); }} className="mt-4 inline-flex items-center justify-center gap-2 py-2.5 rounded-sm border border-quiet text-[#7a2a28] font-mono text-[11px] tracking-[0.2em] uppercase"><LogOut className="h-3.5 w-3.5" /> Sign out</button>}<button onClick={() => go({ label: 'Join', route: '/get-involved' })} className="mt-5 font-mono text-[11px] tracking-[0.2em] uppercase px-4 py-2.5 rounded-full bg-[#1f3d2b] text-[#faf7f2]">Join the Continuum</button></div></div>}
      </header>
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} initialMode="signin" />
    </>
  );
};

const Monogram: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
    <g fill="none" stroke="#1f3d2b" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="16" cy="16" r="14" stroke="#b8962a" strokeWidth="1" />
      <path d="M16,7 C12,11 12,15 16,17 C20,15 20,11 16,7 Z" />
      <path d="M9,18 C12,18 14,20 14,23 C11,23 9,21 9,18 Z" />
      <path d="M23,18 C20,18 18,20 18,23 C21,23 23,21 23,18 Z" />
      <path d="M16,17 L16,26" />
    </g>
  </svg>
);

export default Navbar;
