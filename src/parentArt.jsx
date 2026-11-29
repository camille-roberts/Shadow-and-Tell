// Drawings for the parent page's reading room. All decorative (aria-hidden).

const INK = "#2B2622";

export function Lamp() {
  return (
    <svg aria-hidden="true" width="80" height="200" viewBox="0 0 80 220">
      <circle cx="40" cy="40" r="44" fill="#F6D98B" opacity="0.35" />
      <path d="M18 10 L62 10 L74 60 L6 60 Z" fill="#F3E2B8" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <line x1="40" y1="60" x2="40" y2="204" stroke={INK} strokeWidth="3" />
      <ellipse cx="40" cy="208" rx="22" ry="6" fill="#6E5236" stroke={INK} strokeWidth="2" />
    </svg>
  );
}

export function ShadowTellSign() {
  return (
    <div aria-hidden="true" className="p-board">
      <span>Shadow</span>
      <span className="amp">&amp;</span>
      <span>Tell</span>
    </div>
  );
}

export function BearChair() {
  const fur = { fill: "#A67C52", stroke: INK, strokeWidth: 3 };
  const chair = { fill: "#C9B79C", stroke: INK, strokeWidth: 3 };
  return (
    <svg aria-hidden="true" width="240" height="250" viewBox="0 0 280 300">
      <path d="M60 80 Q60 30 140 30 Q220 30 220 80 L220 205 L60 205 Z" {...chair} strokeLinejoin="round" />
      <rect x="66" y="195" width="148" height="48" rx="10" fill="#BBA787" stroke={INK} strokeWidth="3" />
      <line x1="82" y1="242" x2="78" y2="288" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <line x1="198" y1="242" x2="202" y2="288" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="140" cy="172" rx="42" ry="40" {...fur} />
      <circle cx="111" cy="76" r="13" {...fur} />
      <circle cx="169" cy="76" r="13" {...fur} />
      <circle cx="140" cy="108" r="37" {...fur} />
      <ellipse cx="140" cy="122" rx="15" ry="11" fill="#D9B48A" stroke={INK} strokeWidth="2" />
      <ellipse cx="140" cy="116" rx="5" ry="4" fill={INK} />
      <circle cx="126" cy="100" r="3.2" fill={INK} />
      <circle cx="154" cy="100" r="3.2" fill={INK} />
      <ellipse cx="117" cy="210" rx="16" ry="11" {...fur} />
      <ellipse cx="163" cy="210" rx="16" ry="11" {...fur} />
      <path d="M108 150 L140 160 L172 150 L172 188 L140 198 L108 188 Z" fill="#FFF8EC" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <line x1="140" y1="160" x2="140" y2="198" stroke={INK} strokeWidth="2" />
      <circle cx="108" cy="172" r="10" {...fur} />
      <circle cx="172" cy="172" r="10" {...fur} />
      <rect x="38" y="140" width="48" height="96" rx="22" {...chair} />
      <rect x="194" y="140" width="48" height="96" rx="22" {...chair} />
    </svg>
  );
}

export function Plant() {
  const leaf = { fill: "#6E8B5B", stroke: INK, strokeWidth: 2 };
  return (
    <svg aria-hidden="true" width="110" height="160" viewBox="0 0 140 200">
      <path d="M70 120 C66 80 50 60 40 30" fill="none" stroke="#4E6B3F" strokeWidth="3" />
      <path d="M72 120 C80 85 96 60 108 40" fill="none" stroke="#4E6B3F" strokeWidth="3" />
      <ellipse cx="40" cy="30" rx="14" ry="8" {...leaf} transform="rotate(-35 40 30)" />
      <ellipse cx="52" cy="62" rx="14" ry="8" {...leaf} transform="rotate(-20 52 62)" />
      <ellipse cx="108" cy="40" rx="14" ry="8" {...leaf} transform="rotate(30 108 40)" />
      <ellipse cx="92" cy="72" rx="14" ry="8" {...leaf} transform="rotate(20 92 72)" />
      <path d="M30 120 L110 120 L100 195 L40 195 Z" fill="#B5654A" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}

export function TeaTable() {
  return (
    <svg aria-hidden="true" width="150" height="130" viewBox="0 0 160 140">
      <path d="M60 36 C56 26 66 22 62 12" fill="none" stroke="#8C8378" strokeWidth="2" />
      <rect x="48" y="38" width="26" height="22" rx="4" fill="#FFFDF7" stroke={INK} strokeWidth="2.5" />
      <path d="M74 44 C84 44 84 56 74 56" fill="none" stroke={INK} strokeWidth="2.5" />
      <path d="M84 62 L106 56 L128 62 L128 72 L106 66 L84 72 Z" fill="#FFF8EC" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <ellipse cx="80" cy="76" rx="62" ry="12" fill="#9C7650" stroke={INK} strokeWidth="3" />
      <line x1="44" y1="86" x2="38" y2="134" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <line x1="116" y1="86" x2="122" y2="134" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <line x1="80" y1="88" x2="80" y2="134" stroke={INK} strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function StoryStack() {
  return (
    <svg aria-hidden="true" width="150" height="130" viewBox="0 0 160 140">
      <rect x="28" y="108" width="112" height="22" rx="3" fill="#2F4B6E" stroke={INK} strokeWidth="2.5" />
      <rect x="20" y="86" width="108" height="22" rx="3" fill="#7A3B2E" stroke={INK} strokeWidth="2.5" />
      <rect x="34" y="64" width="100" height="22" rx="3" fill="#3F6B4E" stroke={INK} strokeWidth="2.5" />
      <rect x="26" y="44" width="96" height="20" rx="3" fill="#8A6A2F" stroke={INK} strokeWidth="2.5" />
    </svg>
  );
}

export function SettingsNotebook() {
  return (
    <svg aria-hidden="true" width="150" height="130" viewBox="0 0 160 140">
      <g transform="rotate(-10 80 75)">
        <rect x="34" y="28" width="96" height="100" rx="6" fill="#FFFDF7" stroke={INK} strokeWidth="3" />
        <line x1="52" y1="56" x2="114" y2="56" stroke="#8C8378" strokeWidth="2" />
        <line x1="52" y1="74" x2="114" y2="74" stroke="#8C8378" strokeWidth="2" />
        <line x1="52" y1="92" x2="100" y2="92" stroke="#8C8378" strokeWidth="2" />
        {[40, 60, 80, 100].map((y) => (
          <circle key={y} cx="46" cy={y} r="4" fill="none" stroke={INK} strokeWidth="2" />
        ))}
      </g>
    </svg>
  );
}
