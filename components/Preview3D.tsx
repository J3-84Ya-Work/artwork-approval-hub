"use client";
// A turnable carton built from the order's own colours and text. It shows the shape of the pack, not the print file.
import { RotateCcw, RotateCw } from "lucide-react";
import { useRef, useState } from "react";
import { Btn } from "@/components/ui";
import type { Request } from "@/lib/types";

const W = 150, H = 230, D = 64;
function Carton({ r }: { r: Request }) {
  const [rot, setRot] = useState({ x: -14, y: -32 }); const last = useRef<{ x: number; y: number } | null>(null);
  const [p, s] = r.palette; const turn = (d: number) => setRot((v) => ({ ...v, y: v.y + d }));
  const face = "absolute flex flex-col items-center justify-center overflow-hidden text-center [backface-visibility:hidden]";
  return (
    <div>
      <div role="img" aria-label={`3D preview of the ${r.product} pack. Drag, or use the arrow keys, to turn it.`} tabIndex={0}
        onPointerDown={(e) => { last.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (!last.current) return; const dx = e.clientX - last.current.x, dy = e.clientY - last.current.y; last.current = { x: e.clientX, y: e.clientY }; setRot((v) => ({ x: Math.max(-70, Math.min(70, v.x - dy * 0.6)), y: v.y + dx * 0.6 })); }}
        onPointerUp={() => (last.current = null)} onKeyDown={(e) => { if (e.key === "ArrowLeft") turn(-20); if (e.key === "ArrowRight") turn(20); if (e.key === "ArrowUp") setRot((v) => ({ ...v, x: Math.min(70, v.x + 12) })); if (e.key === "ArrowDown") setRot((v) => ({ ...v, x: Math.max(-70, v.x - 12) })); }}
        className="light-table grid h-[330px] cursor-grab touch-none place-items-center overflow-hidden rounded-xl select-none active:cursor-grabbing" style={{ perspective: 900 }}>
        <div className="relative transition-transform duration-100" style={{ width: W, height: H, transformStyle: "preserve-3d", transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)` }}>
          <div className={face} style={{ width: W, height: H, background: p, transform: `translateZ(${D / 2}px)` }}>
            <span className="text-[10px] font-bold tracking-[0.25em] text-white/80">{r.brand.toUpperCase()}</span>
            <i className="my-3 grid size-16 place-items-center rounded-full" style={{ background: s }}><i className="size-8 rounded-full bg-white/30" /></i>
            <b className="px-2 text-lg leading-tight text-white">{r.product}</b>
            <span className="mt-2 rounded bg-white/90 px-2 py-0.5 text-[10px] font-bold" style={{ color: s }}>NET {r.spec.netContent}</span>
          </div>
          <div className={face} style={{ width: W, height: H, background: "#f6f0df", transform: `rotateY(180deg) translateZ(${D / 2}px)` }}>
            <b className="text-[10px] text-ink-3">Ingredients</b>
            <div className="my-2 grid w-24 gap-1">{[90, 100, 70, 95, 60].map((w, i) => <i key={i} className="h-1 rounded bg-ink/20" style={{ width: `${w}%` }} />)}</div>
            <i className="mt-2 block h-12 w-24 bg-white" style={{ backgroundImage: "repeating-linear-gradient(90deg,#111 0 2px,#fff 2px 4px,#111 4px 5px,#fff 5px 8px)" }} />
          </div>
          <div className={face} style={{ width: D, height: H, left: (W - D) / 2, background: s, transform: `rotateY(90deg) translateZ(${W / 2}px)` }}><b className="-rotate-90 whitespace-nowrap text-base text-white">{r.product}</b></div>
          <div className={face} style={{ width: D, height: H, left: (W - D) / 2, background: s, transform: `rotateY(-90deg) translateZ(${W / 2}px)` }}><b className="rotate-90 whitespace-nowrap text-base text-white">{r.brand}</b></div>
          <div className={face} style={{ width: W, height: D, top: (H - D) / 2, background: p, filter: "brightness(1.12)", transform: `rotateX(90deg) translateZ(${H / 2}px)` }} />
          <div className={face} style={{ width: W, height: D, top: (H - D) / 2, background: p, filter: "brightness(0.7)", transform: `rotateX(-90deg) translateZ(${H / 2}px)` }} />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3"><p className="text-[13px] text-mute">Drag to turn it. This shows the shape and colours of the pack, not the print file.</p>
        <span className="flex gap-1"><Btn size="sm" aria-label="Turn left" onClick={() => turn(-30)}><RotateCcw size={15} /></Btn><Btn size="sm" aria-label="Turn right" onClick={() => turn(30)}><RotateCw size={15} /></Btn></span></div>
    </div>
  );
}

export const Preview3D = Carton;
