"use client";
import { FileCheck2, LoaderCircle, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { bytes, cn, short } from "@/lib/format";
import { sha256, hashFile } from "@/lib/sha256";
import type { FileMeta } from "@/lib/engine";

export interface Picked extends FileMeta { demo?: boolean }
const OK_EXT = /\.(pdf|ai|psd|indd|eps|zip|png|jpe?g|tiff?|svg|xml)$/i;
const MAX = 250 * 1024 * 1024; // mock-up hashes in the browser; the real service uses resumable multipart uploads

/** Hashes the exact bytes of each dropped file (SHA-256, real). Rejects wrong types and oversize files with readable messages. */
export function DropZone({ files, onChange, multiple, sampleName, label = "Drop files here or choose from your computer" }: { files: Picked[]; onChange: (f: Picked[]) => void; multiple?: boolean; sampleName?: string; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [msgs, setMsgs] = useState<string[]>([]);

  async function take(list: FileList | File[]) {
    setBusy(true); const errs: string[] = []; const next = multiple ? [...files] : [];
    for (const f of Array.from(list)) {
      if (!OK_EXT.test(f.name)) { errs.push(`${f.name}: this file type is not accepted. Use PDF, AI, PSD, INDD, EPS, TIFF, PNG, JPG or ZIP.`); continue; }
      if (f.size > MAX) { errs.push(`${f.name}: ${bytes(f.size)} is over the ${bytes(MAX)} limit of this mock-up.`); continue; }
      if (f.size === 0) { errs.push(`${f.name}: the file is empty.`); continue; }
      const h = await hashFile(f);
      const dup = next.find((x) => x.sha256 === h);
      if (dup) { errs.push(`${f.name}: identical to ${dup.name} (same SHA-256), so it was not added again.`); continue; }
      next.push({ name: f.name, size: f.size, mime: f.type || "application/octet-stream", sha256: h });
    }
    setMsgs(errs); onChange(multiple ? next : next.slice(0, 1)); setBusy(false);
  }
  const sample = () => {
    const n = sampleName ?? "sample_artwork.pdf"; const salt = `${n}:${Math.random()}`;
    const p: Picked = { name: n, size: 1_800_000 + Math.floor(Math.random() * 4_000_000), mime: "application/pdf", sha256: sha256(salt), demo: true };
    onChange(multiple ? [...files, p] : [p]); setMsgs([]);
  };

  return (
    <div>
      <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }}
        className={cn("grid place-items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors", over ? "border-cyan bg-cyan-soft" : "border-line bg-plate/60")}>
        {busy ? <LoaderCircle className="animate-spin text-cyan" /> : <Upload className="text-mute" />}
        <p className="text-sm font-semibold">{busy ? "Calculating SHA-256 of the exact bytes…" : label}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => input.current?.click()} className="h-9 rounded-lg bg-sheet px-3.5 text-[13px] font-semibold ring-1 ring-line hover:bg-plate">Choose file{multiple ? "s" : ""}</button>
          <button type="button" onClick={sample} className="h-9 rounded-lg px-3.5 text-[13px] font-semibold text-cyan hover:bg-cyan-soft">Use a sample file</button>
        </div>
        <input ref={input} type="file" multiple={multiple} hidden onChange={(e) => e.target.files && take(e.target.files)} />
      </div>
      {msgs.length > 0 && <ul className="mt-2 grid gap-1 text-[13px] font-medium text-magenta" role="alert">{msgs.map((m) => <li key={m}>{m}</li>)}</ul>}
      {files.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {files.map((f) => (
            <li key={f.sha256} className="flex items-center gap-3 rounded-lg bg-sheet p-3 ring-1 ring-line">
              <FileCheck2 size={20} className="shrink-0 text-green" />
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{f.name}</p><p className="font-mono text-xs text-mute">{bytes(f.size)} · {short(f.sha256, 12)}{f.demo && " · sample"}</p></div>
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange(files.filter((x) => x !== f))} className="grid size-8 place-items-center rounded-md text-mute hover:bg-plate"><X size={16} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
