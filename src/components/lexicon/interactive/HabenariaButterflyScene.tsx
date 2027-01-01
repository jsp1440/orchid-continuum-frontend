import React from 'react';
import type { SceneProps } from './scenes';

/**
 * Schematic side view of one Habenaria rhodocheila flower and a swallowtail.
 * Arrangement of parts follows Chen et al. 2021, Figures 1b, 1c and 4a:
 * a hood, two arms with a viscidium at each tip, a small median rostellar lobe
 * at the spur entrance, and a stigma lobe below each arm.
 */
interface Pose { head: number; tongue: 'coiled' | 'shallow' | 'deep'; carried: boolean; turned: boolean; flower: 'first' | 'between' | 'next'; pollen: boolean; labels: string[]; focus?: 'lobe' | 'viscidium' | 'stigma' }

const POSES: Record<string, Pose> = {
  arrive: { head: 215, tongue: 'coiled', carried: false, turned: false, flower: 'first', pollen: false, labels: ['lip', 'spur', 'column'] },
  lobe: { head: 95, tongue: 'shallow', carried: false, turned: false, flower: 'first', pollen: false, labels: ['lobe', 'tongue'], focus: 'lobe' },
  push: { head: 0, tongue: 'deep', carried: false, turned: false, flower: 'first', pollen: false, labels: ['nectar', 'column', 'tongue'] },
  stick: { head: 0, tongue: 'deep', carried: false, turned: false, flower: 'first', pollen: false, labels: ['viscidium', 'caudicle', 'pollinium'], focus: 'viscidium' },
  withdraw: { head: 215, tongue: 'coiled', carried: true, turned: false, flower: 'first', pollen: false, labels: ['carried', 'emptied'] },
  reposition: { head: 215, tongue: 'coiled', carried: true, turned: true, flower: 'between', pollen: false, labels: ['turned'] },
  deposit: { head: 112, tongue: 'shallow', carried: true, turned: true, flower: 'next', pollen: true, labels: ['stigma'], focus: 'stigma' },
};

const INK = '#2B2438';
const Label: React.FC<{ on: boolean; x: number; y: number; to: [number, number]; text: string; anchor?: 'start' | 'end' | 'middle' }> = ({ on, x, y, to, text, anchor = 'start' }) => (
  <g style={{ opacity: on ? 1 : 0, transition: 'opacity 500ms' }} aria-hidden={!on}>
    <line x1={x + (anchor === 'end' ? 6 : anchor === 'middle' ? 0 : -6)} y1={anchor === 'middle' ? y + 8 : y - 6} x2={to[0]} y2={to[1]} stroke={INK} strokeWidth="1.5" />
    <circle cx={to[0]} cy={to[1]} r="3.5" fill={INK} />
    <text x={x} y={y} textAnchor={anchor} fontSize="21" fontWeight="600" fill={INK} stroke="#F4F1E6" strokeWidth="5" paintOrder="stroke" strokeLinejoin="round">{text}</text>
  </g>
);

/** Drawn with the viscidium at (0, 0) so that it turns around its sticky end. */
const Pollinarium: React.FC = () => (
  <g>
    <path d="M0 0 C-14 -26 -32 -52 -50 -76" fill="none" stroke="#C9A94E" strokeWidth="5" strokeLinecap="round" />
    <path d="M-44 -72 C-58 -66 -74 -80 -82 -96 C-90 -114 -78 -126 -64 -118 C-50 -110 -40 -84 -44 -72 Z" fill="#F3DC86" stroke={INK} strokeWidth="1.8" />
    {[[-56, -84], [-66, -92], [-60, -100], [-72, -104], [-66, -112]].map(([cx, cy]) => <circle key={`${cx}${cy}`} cx={cx} cy={cy} r="2.6" fill="#D9BB55" />)}
    <ellipse cx="0" cy="0" rx="7" ry="6" fill="#D9531E" stroke={INK} strokeWidth="1.8" />
  </g>
);

const ExperimentChart: React.FC = () => {
  const rows = [
    { label: 'Flowers with at least one pollinium removed', intact: 75.3, removed: 86.66 },
    { label: 'Flowers that received pollen', intact: 83.33, removed: 70 },
  ];
  return (
    <div className="grid gap-6 bg-[#F4F1E6] p-5 dark:bg-lex-surface sm:p-8" role="img" aria-label="With the lobe intact, 75.30 percent of flowers had at least one pollinium removed and 83.33 percent of flowers received pollen. With the lobe cut away, 86.66 percent of flowers had at least one pollinium removed and 70.00 percent of flowers received pollen.">
      {rows.map((row) => (
        <div key={row.label}>
          <p className="text-[1.0625rem] font-semibold text-lex-strong">{row.label}</p>
          {([['Lobe intact', row.intact, 'bg-[#4A7C59] dark:bg-[#7FBF95]'], ['Lobe cut away', row.removed, 'bg-[#C2571A] dark:bg-[#F0995E]']] as const).map(([name, value, colour]) => (
            <div key={name} className="mt-2 grid grid-cols-[7.5rem,1fr] items-center gap-3 text-[0.9375rem] text-lex-ink">
              <span>{name}</span>
              <span className="flex items-center gap-2"><span className={`h-6 rounded-r-sm ${colour}`} style={{ width: `${value * 0.8}%` }} /><span className="font-semibold">{value.toFixed(2)}%</span></span>
            </div>
          ))}
        </div>
      ))}
      <p className="text-[0.875rem] text-lex-muted">Percentages of flowers, 30 in each group. Stuck to: the space between the palpi (lobe intact), the eyes (lobe cut away).</p>
    </div>
  );
};

export const HabenariaButterflyScene: React.FC<SceneProps> = ({ stepId, reducedMotion }) => {
  if (stepId === 'experiment') return <ExperimentChart />;
  const pose = POSES[stepId] ?? POSES.arrive;
  const move = reducedMotion ? 'none' : 'transform 1600ms cubic-bezier(.45,.05,.35,1), opacity 700ms';
  const fade = reducedMotion ? 'none' : 'opacity 700ms';
  const has = (name: string) => pose.labels.includes(name);
  const tongueIn = pose.tongue !== 'coiled';
  return (
    <svg viewBox="0 0 900 600" role="img" aria-label="Schematic side view of an orange orchid flower on the left and a butterfly head on the right" className="block h-auto w-full" fontFamily="inherit">
      <rect width="900" height="600" fill="#F4F1E6" />

      <g data-part="flower" style={{ opacity: pose.flower === 'between' ? 0.22 : 1, transition: fade }}>
        {/* stalk, ovary and spur */}
        <path d="M322 306 C268 330 212 392 170 520" fill="none" stroke="#6E8F4E" strokeWidth="24" strokeLinecap="round" />
        <path d="M352 316 C346 384 324 470 292 552" fill="none" stroke={INK} strokeWidth="25" strokeLinecap="round" />
        <path d="M352 316 C346 384 324 470 292 552" fill="none" stroke="#DDE5B4" strokeWidth="21" strokeLinecap="round" />
        <path d="M310 506 C304 524 298 538 292 552" fill="none" stroke="#E9A93A" strokeWidth="15" strokeLinecap="round" />
        {/* hood */}
        <path d="M322 306 C268 250 262 140 336 74 C396 92 436 144 438 196 C404 176 376 180 366 214 C360 250 358 282 356 312 Z" fill="#8FB368" stroke={INK} strokeWidth="2.4" />
        {/* lip */}
        <path d="M352 330 C400 322 440 338 476 366 C520 352 556 372 566 402 C548 420 520 422 500 412 C520 440 524 470 500 494 C470 486 448 458 440 424 C420 388 388 356 350 346 Z" fill="#F08A2C" stroke={INK} strokeWidth="2.4" />
        {/* column with its anther */}
        <path d="M326 310 C304 262 304 190 336 130 C364 150 374 196 376 240 L408 254 C416 258 416 270 406 273 L374 276 C372 292 368 304 360 316 Z" fill="#E6EBC2" stroke={INK} strokeWidth="2.2" />
        <path d="M330 176 C322 158 326 142 338 136 C356 152 364 188 372 222 C386 236 396 248 404 260" fill="none" stroke="#B9C48A" strokeWidth="3" />
        {/* median rostellar lobe */}
        {pose.focus === 'lobe' ? <circle cx="374" cy="294" r="26" fill="#6B3FA0" opacity=".22" /> : null}
        <path d="M360 304 L386 280 L380 310 Z" fill="#B7A3D6" stroke={INK} strokeWidth="2" />
        {/* stigma lobe */}
        {pose.focus === 'stigma' ? <circle cx="396" cy="300" r="26" fill="#6B3FA0" opacity=".22" /> : null}
        <path d="M380 288 C392 282 408 290 408 302 C406 312 392 312 384 304 Z" fill="#D8573A" stroke={INK} strokeWidth="2" />
        <g data-part="stigma-pollen" style={{ opacity: pose.pollen ? 1 : 0, transition: reducedMotion ? 'none' : 'opacity 500ms 1500ms' }}>
          {[[392, 291], [399, 294], [404, 300], [397, 302]].map(([cx, cy]) => <circle key={`${cx}${cy}`} cx={cx} cy={cy} r="4" fill="#F3DC86" stroke={INK} strokeWidth="1" />)}
        </g>
        {/* the flower's own pollinarium, gone once it has been carried off */}
        <g data-part="own-pollinarium" transform="translate(408 263)" style={{ opacity: pose.carried && pose.flower !== 'next' ? 0 : 1 }}><Pollinarium /></g>
      </g>

      {/* tongue inside the flower */}
      <path d="M548 292 C480 306 410 296 372 312 C352 324 350 352 346 384" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" style={{ opacity: pose.tongue === 'shallow' ? 1 : 0, transition: reducedMotion ? 'none' : `opacity 300ms ${pose.tongue === 'shallow' ? '1300ms' : '0ms'}` }} />
      <path d="M440 290 C410 302 372 300 354 318 C350 384 326 460 302 524" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" style={{ opacity: pose.tongue === 'deep' ? 1 : 0, transition: reducedMotion ? 'none' : `opacity 300ms ${pose.tongue === 'deep' ? '1200ms' : '0ms'}` }} />

      <g data-part="butterfly" style={{ transform: `translate(${pose.head}px, 0px)`, transition: move }}>
        <path d="M522 250 C560 120 660 40 790 26 C800 110 742 214 590 268 Z" fill="#2F2A33" stroke={INK} strokeWidth="2" />
        <path d="M668 110 C700 86 736 84 752 92 C744 122 716 146 688 154 Z" fill="#F4EFE2" />
        <path d="M530 272 C640 250 760 262 806 300 C740 322 610 318 530 298 Z" fill="#3B3540" stroke={INK} strokeWidth="2" />
        <path d="M480 226 C470 170 444 126 404 96" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <ellipse cx="399" cy="92" rx="11" ry="6" transform="rotate(38 399 92)" fill={INK} />
        <circle cx="492" cy="264" r="44" fill="#4A434F" stroke={INK} strokeWidth="2.4" />
        <circle cx="488" cy="252" r="23" fill="#17131C" /><circle cx="480" cy="244" r="6" fill="#fff" opacity=".8" />
        <path d="M458 288 C436 290 418 276 420 256 C428 246 444 250 456 264 Z" fill="#8C8391" stroke={INK} strokeWidth="2" />
        <path d="M456 296 C432 300 430 330 452 334 C470 334 474 314 458 312 C450 312 448 320 454 324" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" style={{ opacity: tongueIn ? 0 : 1, transition: reducedMotion ? 'none' : 'opacity 250ms' }} />
        {pose.focus === 'viscidium' ? <circle cx="414" cy="263" r="24" fill="#6B3FA0" opacity=".28" /> : null}
        <g data-part="carried-pollinarium" style={{ opacity: pose.carried ? 1 : 0 }}>
          <g style={{ transform: `translate(414px, 263px) rotate(${pose.turned ? -66 : 0}deg)`, transition: move }}><Pollinarium /></g>
        </g>
      </g>

      <text x="24" y="38" fontSize="20" fontWeight="600" fill={INK}>{pose.flower === 'first' ? 'First flower' : pose.flower === 'next' ? 'Next flower' : 'On the way to another flower'}</text>
      <Label on={has('lip')} x={596} y={466} to={[520, 452]} text="lip" />
      <Label on={has('spur')} x={356} y={574} to={[306, 520]} text="spur" />
      <Label on={has('nectar')} x={356} y={574} to={[300, 530]} text="nectar in the spur" />
      <Label on={has('column')} x={204} y={236} to={[322, 250]} text="column" anchor="end" />
      <Label on={has('lobe')} x={222} y={236} to={[370, 298]} text="rostellar lobe" anchor="end" />
      <Label on={has('tongue')} x={222} y={404} to={stepId === 'push' ? [345, 398] : [347, 372]} text="tongue" anchor="end" />
      <Label on={has('viscidium')} x={560} y={366} to={[412, 268]} text="viscidium, stuck between the palpi" />
      <Label on={has('caudicle')} x={222} y={222} to={[378, 220]} text="caudicle" anchor="end" />
      <Label on={has('pollinium')} x={222} y={130} to={[336, 158]} text="pollinium" anchor="end" />
      <Label on={has('carried')} x={470} y={78} to={[560, 158]} text="pollinium, pulled out" anchor="middle" />
      <Label on={has('emptied')} x={222} y={130} to={[338, 158]} text="empty place" anchor="end" />
      <Label on={has('turned')} x={420} y={200} to={[522, 268]} text="pollinium, swung forward" anchor="middle" />
      <Label on={has('stigma')} x={222} y={372} to={[392, 302]} text="stigma lobe" anchor="end" />

      {/* front view of the entrance */}
      <g transform="translate(652 384)">
        <rect width="228" height="200" rx="6" fill="#FFFDF7" stroke="#CFC8B4" strokeWidth="1.5" />
        <text x="12" y="26" fontSize="18" fontWeight="600" fill={INK}>Entrance, from the front</text>
        <path d="M114 40 C82 62 72 104 72 142 L156 142 C156 104 146 62 114 40 Z" fill="#8FB368" stroke={INK} strokeWidth="1.8" />
        <path d="M114 62 C98 86 92 116 92 142 L136 142 C136 116 130 86 114 62 Z" fill="#E6EBC2" stroke={INK} strokeWidth="1.4" />
        <path d="M84 142 L144 142 L134 190 L94 190 Z" fill="#F08A2C" stroke={INK} strokeWidth="1.8" />
        <ellipse cx="103" cy="142" rx="8" ry="6" fill="#3A2B22" /><ellipse cx="125" cy="142" rx="8" ry="6" fill="#3A2B22" />
        <path d="M108 146 L114 126 L120 146 Z" fill="#B7A3D6" stroke={INK} strokeWidth="1.6" />
        {[84, 144].map((x) => <g key={x}><path d={`M${x} 138 L${x} 104`} stroke="#EC9A3C" strokeWidth="8" strokeLinecap="round" /><path d={`M${x} 144 q${x < 100 ? -8 : 8} 8 ${x < 100 ? -3 : 3} 16`} fill="none" stroke="#D8573A" strokeWidth="8" strokeLinecap="round" /></g>)}
        <circle cx="84" cy="100" r="5.5" fill="#D9531E" stroke={INK} strokeWidth="1.2" />
        <circle cx="144" cy="100" r="5.5" fill="#D9531E" stroke={INK} strokeWidth="1.2" style={{ opacity: pose.carried && pose.flower === 'first' ? 0.12 : 1 }} />
        <g style={{ opacity: tongueIn ? 1 : 0, transition: fade }}><path d="M125 141 C140 152 168 156 198 150" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" /><text x="158" y="180" fontSize="16" fill={INK}>one side</text></g>
      </g>
    </svg>
  );
};
