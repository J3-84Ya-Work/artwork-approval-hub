// Procedural packaging proof (folding carton flat with dieline, crop marks, registration targets, colour bar).
// DEMO RENDER: a real build shows a rendition generated from the registered file. Differences between versions
// come from `omit`, so compare views show real, explainable changes.
import type { Request } from "@/lib/types";

export const AREAS: Record<string, { x: number; y: number; w: number; h: number; label: string }> = {
  netWeight: { x: 516, y: 386, w: 98, h: 28, label: "Net weight statement" },
  barcode: { x: 118, y: 322, w: 124, h: 88, label: "Barcode" },
  allergen: { x: 58, y: 232, w: 194, h: 42, label: "Allergen statement" },
};
const OX = 110, OY = 70;

function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
type R = Pick<Request, "id" | "product" | "brand" | "palette" | "spec">;
export interface Mark { key: string; kind: "added" | "removed" }

export function ProofArt({ r, omit = [], slug, marks = true, marked = [], className }: { r: R; omit?: string[]; slug?: string; marks?: boolean; marked?: Mark[]; className?: string }) {
  const [p, s] = r.palette; const rnd = rng(r.id);
  const words = r.product.split(" "); const line1 = words[0]; const line2 = words.slice(1).join(" ");
  const mix = (pct: number, with_ = "white") => `color-mix(in srgb, ${p} ${pct}%, ${with_})`;
  const bars = Array.from({ length: 34 }, () => 1 + Math.floor(rnd() * 3));
  let bx = 0;
  const dots = Array.from({ length: 9 }, () => ({ x: 640 + rnd() * 90, y: 110 + rnd() * 290, r: 6 + rnd() * 16 }));
  const cut = "#D6007F", fold = "#00A0E0";
  const vb = marks ? "0 0 960 700" : "92 54 776 470";
  return (
    <svg viewBox={vb} className={className} role="img" aria-label={`Proof preview of ${r.product} carton (demo render)`} fontFamily="var(--font-grotesk), sans-serif">
      <rect x="0" y="0" width="960" height="700" fill="#fff" />
      {marks && (
        <g stroke="#111" strokeWidth="0.8" fill="none">
          {[[OX, OY + 10, -1, -1], [OX + 740, OY + 10, 1, -1], [OX, OY + 500, -1, 1], [OX + 740, OY + 500, 1, 1]].map(([x, y, sx, sy], i) => (
            <path key={i} d={`M${x + sx * 10} ${y} h${sx * 28} M${x} ${y + sy * 10} v${sy * 28}`} />
          ))}
          {[[OX + 370, 34], [56, OY + 255]].map(([x, y], i) => (<g key={i}><circle cx={x} cy={y} r="9" /><circle cx={x} cy={y} r="3" /><path d={`M${x - 15} ${y} h30 M${x} ${y - 15} v30`} /></g>))}
          <g stroke="none">
            {["#00AEEF", "#EC008C", "#FFF200", "#111", "#00AEEF99", "#EC008C99", "#FFF20099", "#11111199", "#ED1C24", "#00A651", "#2E3192"].map((c, i) => <rect key={i} x={OX + 40 + i * 28} y={OY + 540} width="26" height="18" fill={c} />)}
          </g>
          <text x={OX} y="34" fontSize="9.5" fill="#444" stroke="none">{slug ?? `${r.id}  ${r.brand} ${r.product}`}</text>
          <g stroke="none" fontSize="9" fill="#444">
            <path d={`M${OX + 560} ${OY + 556} h30`} stroke={cut} strokeWidth="1.6" /><text x={OX + 596} y={OY + 559}>Cut</text>
            <path d={`M${OX + 640} ${OY + 556} h30`} stroke={fold} strokeWidth="1.6" strokeDasharray="5 3" /><text x={OX + 676} y={OY + 559}>Fold</text>
          </g>
        </g>
      )}
      <g transform={`translate(${OX} ${OY})`}>
        {/* panels */}
        <rect x="40" y="90" width="230" height="330" fill={mix(14)} />
        <rect x="270" y="90" width="120" height="330" fill={mix(78, "black")} />
        <rect x="390" y="90" width="230" height="330" fill={p} />
        <rect x="620" y="90" width="120" height="330" fill={s} />
        <rect x="0" y="100" width="40" height="310" fill={mix(40)} />
        <rect x="40" y="10" width="230" height="80" rx="20" fill={mix(14)} /><rect x="390" y="10" width="230" height="80" rx="20" fill={p} />
        <rect x="40" y="420" width="230" height="80" rx="20" fill={mix(14)} /><rect x="390" y="420" width="230" height="80" rx="20" fill={p} />
        <path d="M270 90 L280 55 H380 L390 90Z M270 420 L280 455 H380 L390 420Z" fill={mix(78, "black")} />
        <path d="M620 90 L630 55 H730 L740 90Z M620 420 L630 455 H730 L740 420Z" fill={s} />

        {/* front */}
        <text x="505" y="132" textAnchor="middle" fontSize="15" fontWeight="700" letterSpacing="5" fill="#fff" opacity=".92">{r.brand.toUpperCase()}</text>
        <circle cx="505" cy="236" r="76" fill={s} /><circle cx="505" cy="236" r="56" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="2" /><circle cx="505" cy="236" r="34" fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="2" />
        {Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return <path key={i} d={`M${505 + Math.cos(a) * 84} ${236 + Math.sin(a) * 84} L${505 + Math.cos(a) * 100} ${236 + Math.sin(a) * 100}`} stroke={s} strokeWidth="5" strokeLinecap="round" />; })}
        <text x="505" y={line2 ? 342 : 360} textAnchor="middle" fontSize="34" fontWeight="800" fill="#fff" letterSpacing="-1">{line1}</text>
        {line2 && <text x="505" y="376" textAnchor="middle" fontSize="34" fontWeight="800" fill="#fff" letterSpacing="-1">{line2}</text>}
        <text x="408" y="406" fontSize="10.5" fontWeight="600" fill="#fff" opacity=".85">Small-batch baked</text>
        {!omit.includes("netWeight") && <text x="608" y="406" textAnchor="end" fontSize="13" fontWeight="800" fill="#fff">NET WT. {r.spec.netContent}</text>}

        {/* back */}
        <text x="58" y="124" fontSize="12" fontWeight="800" fill={mix(70, "black")}>Ingredients</text>
        {Array.from({ length: 6 }, (_, i) => <rect key={i} x="58" y={136 + i * 14} width={150 + ((i * 37) % 44)} height="5" rx="2.5" fill={mix(35)} />)}
        {!omit.includes("allergen") && (
          <g><rect x="58" y="236" width="190" height="36" rx="4" fill="none" stroke={mix(70, "black")} strokeWidth="1.4" /><text x="68" y="251" fontSize="9" fontWeight="800" fill={mix(70, "black")}>ALLERGEN ADVICE</text><text x="68" y="264" fontSize="9" fill={mix(70, "black")}>Contains tree nuts and oats.</text></g>
        )}
        {!omit.includes("barcode") && (
          <g><rect x="120" y="326" width="120" height="82" rx="3" fill="#fff" />
            {bars.map((w, i) => { const x = 130 + bx; bx += w * 2 + 1.5; return i % 2 === 0 && x < 228 ? <rect key={i} x={x} y="334" width={w * 1.8} height="54" fill="#111" /> : null; })}
            <text x="180" y="402" textAnchor="middle" fontSize="8.5" fontFamily="var(--font-plex), monospace" fill="#111">8 901234 567890</text></g>
        )}
        <rect x="60" y="372" width="34" height="34" rx="4" fill="none" stroke={mix(70, "black")} strokeWidth="1.2" /><text x="77" y="394" textAnchor="middle" fontSize="9" fontWeight="800" fill={mix(70, "black")}>FSC</text>

        {/* sides */}
        <text transform="translate(338 255) rotate(-90)" textAnchor="middle" fontSize="26" fontWeight="800" fill="#fff" letterSpacing="-.5">{r.product}</text>
        <rect x="288" y="350" width="84" height="50" rx="3" fill="none" stroke="#fff" strokeOpacity=".7" />{[0, 1, 2, 3].map((i) => <path key={i} d={`M294 ${362 + i * 10} h72`} stroke="#fff" strokeOpacity=".5" />)}
        {dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#fff" opacity=".22" />)}

        {/* dieline */}
        <g fill="none" strokeWidth="1.5" stroke={cut}>
          <path d="M40 90 L0 110 V400 L40 420" /><path d="M40 90 V30 Q40 10 60 10 H250 Q270 10 270 30 V90" /><path d="M390 90 V30 Q390 10 410 10 H600 Q620 10 620 30 V90" />
          <path d="M40 420 V480 Q40 500 60 500 H250 Q270 500 270 480 V420" /><path d="M390 420 V480 Q390 500 410 500 H600 Q620 500 620 480 V420" />
          <path d="M270 90 L280 55 H380 L390 90 M270 420 L280 455 H380 L390 420 M620 90 L630 55 H730 L740 90 M620 420 L630 455 H730 L740 420 M740 90 V420" />
        </g>
        <g fill="none" strokeWidth="1.3" stroke={fold} strokeDasharray="6 4">
          <path d="M40 90 V420 M270 90 V420 M390 90 V420 M620 90 V420 M40 90 H740 M40 420 H740" />
        </g>

        {marked.map((m, i) => { const a = AREAS[m.key]; if (!a) return null; const c = m.kind === "added" ? "#12805C" : "#C4206F"; return (
          <g key={m.key}><rect x={a.x} y={a.y} width={a.w} height={a.h} rx="4" fill={c} fillOpacity=".14" stroke={c} strokeWidth="2.6" strokeDasharray="7 4" />
            <circle cx={a.x} cy={a.y} r="12" fill={c} stroke="#fff" strokeWidth="2" /><text x={a.x} y={a.y + 4.5} textAnchor="middle" fontSize="13" fontWeight="800" fill="#fff">{i + 1}</text></g>
        ); })}
      </g>
    </svg>
  );
}
