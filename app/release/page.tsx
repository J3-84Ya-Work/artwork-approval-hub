"use client";
import { useList } from "@/lib/lists";
import { CircleCheck, CircleX, Download, FileJson, PackageCheck, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Thumb } from "@/components/bits";
import { Btn, Checkbox, Chip, Empty, Field, Hash, Input, LinkBtn, Modal, PageHead, Panel, SectionTitle, Select, Textarea, report } from "@/components/ui";
import { approvedVersion, authorizeRelease, PROD_CHECKS, recordDownload, withdrawRelease } from "@/lib/engine";
import { bytes, cn, downloadText, fmtDateTime, short } from "@/lib/format";
import { can } from "@/lib/perm";
import { sha256 } from "@/lib/sha256";
import { act, useApp } from "@/lib/store";
import type { Release, Request } from "@/lib/types";

const manifestOf = (r: Request, rel: Release) => ({ order: r.id, itemCode: r.itemCode, proofVersion: rel.versionN, proofSha256: rel.proofHash, files: rel.artifacts, authorizedBy: rel.authorizedBy, at: rel.at, validFor: rel.validFor });

function Row({ ok, title, children }: { ok: boolean; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 py-3.5">
      {ok ? <CircleCheck size={20} className="mt-0.5 shrink-0 text-green" /> : <CircleX size={20} className="mt-0.5 shrink-0 text-magenta" />}
      <div className="min-w-0 flex-1"><p className="font-bold">{title}</p><div className="mt-0.5 text-sm text-ink-3">{children}</div></div>
    </li>
  );
}

function ReleasePage() {
  const app = useApp(); const router = useRouter(); const sel = useSearchParams().get("id");
  const [valid, setValid] = useState(""); const [purpose, setPurpose] = useState("Plate making");
  const purposes = useList("purpose", ["Plate making", "Press run", "Reprint", "Quality check"]);
  const [wd, setWd] = useState<Release | null>(null); const [why, setWhy] = useState(""); const [art, setArt] = useState(false);
  if (!app) return null;
  const { db, user } = app;
  const canAuth = can(user, "release:authorize");
  const queue = db.requests.filter((r) => ["PRODUCTION_PREPARATION", "PRODUCTION_RELEASE_REVIEW"].includes(r.status));
  const cur = queue.find((r) => r.id === sel) ?? queue.find((r) => r.status === "PRODUCTION_RELEASE_REVIEW") ?? queue[0];
  const released = db.requests.filter((r) => r.releases.length).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const downloads = released.flatMap((r) => r.releases.flatMap((rel) => rel.downloads.map((d) => ({ ...d, req: r })))).sort((a, b) => b.at.localeCompare(a.at));
  const showQueue = user.role !== "PRODUCTION";

  const av = cur && approvedVersion(cur);
  const arts = cur ? cur.artifacts.filter((a) => av && a.derivedFromProof === av.id && a.proofHash === av.sha256) : [];
  const checksOk = arts.length > 0 && arts.every((a) => PROD_CHECKS.every((c) => a.checks[c]));
  const ready = !!av && checksOk && cur?.status === "PRODUCTION_RELEASE_REVIEW";
  const approver = av?.decisions.find((d) => d.decision === "APPROVED");

  return (
    <>
      <PageHead title={user.role === "PRODUCTION" ? "Released files" : "Production release"} sub={user.role === "PRODUCTION" ? "Only files released here are cleared for the press. Every download is logged with its hash." : "Customer approval covers the proof. Release covers the file that goes on press. A file is released only when its link to the approved proof is verified."} />

      {showQueue && (
        <section className="mb-8">
          <SectionTitle>Ready for release</SectionTitle>
          {queue.length === 0 ? <Panel><Empty title="Nothing waiting" body="Approved artwork appears here once prepress has added a press-ready file." /></Panel> : (
            <div className="grid items-start gap-5 lg:grid-cols-[300px_1fr]">
              <Panel className="overflow-hidden">
                <ul className="divide-y divide-line-2">
                  {queue.map((r) => (
                    <li key={r.id}><button onClick={() => router.replace(`/release?id=${r.id}`)} className={cn("flex w-full items-center gap-3 p-3 text-left hover:bg-plate", cur?.id === r.id && "bg-cyan-soft")}>
                      <Thumb r={r} className="w-16 shrink-0" /><span className="min-w-0"><b className="block truncate text-sm">{r.title}</b>
                        <span className="mt-1 block"><Chip tone={r.status === "PRODUCTION_RELEASE_REVIEW" ? "violet" : "yellow"}>{r.status === "PRODUCTION_RELEASE_REVIEW" ? "Ready to verify" : "Awaiting press file"}</Chip></span></span></button></li>
                  ))}
                </ul>
              </Panel>
              {cur && (
                <Panel className="p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-extrabold tracking-tight">{cur.title}</h2><p className="text-sm text-mute"><span className="font-mono">{cur.id}</span> · <span className="font-mono">{cur.itemCode}</span></p></div><LinkBtn size="sm" href={`/orders/${cur.id}`}>Open order</LinkBtn></div>
                  <ul className="mt-3 divide-y divide-line-2">
                    <Row ok={!!av} title="Customer approval is current">{av ? <>Proof <b>v{av.n}</b> approved by {approver?.byName} on {fmtDateTime(approver!.at)}. No newer version exists.<Hash value={av.sha256} label="Approved proof SHA-256" className="mt-2" /></> : "There is no approved proof that is still current. A newer version may have replaced it."}</Row>
                    <Row ok={arts.length > 0} title="Press file is linked to that proof">{arts.length ? arts.map((a) => (
                      <div key={a.id} className="mb-2"><p><b>{a.filename}</b> · {bytes(a.size)}</p><Hash value={a.sha256} label="Press file SHA-256" className="my-1.5" />
                        <p className="text-mute">Made from proof hash <span className="font-mono">{short(a.proofHash, 8)}</span> by {a.transform}. It is a different file from the proof by design, so equal hashes are not expected.</p></div>
                    )) : "No press file with verified provenance yet. Prepress adds it from the order page."}</Row>
                    <Row ok={checksOk} title="Technical checks passed">{checksOk ? PROD_CHECKS.join(" · ") : "Waiting for the press file and its checks."}</Row>
                  </ul>
                  {canAuth ? (
                    <div className="mt-4 grid items-end gap-3 border-t border-line-2 pt-4 sm:grid-cols-[1fr_auto]">
                      <Field label="Valid for" hint="Job, press or order this release covers.">{(id) => <Input id={id} value={valid} onChange={(e) => setValid(e.target.value)} placeholder={`Press 2 · ${cur.poRef ?? "PO number"}`} />}</Field>
                      <Btn v="approve" size="lg" disabled={cur.status !== "PRODUCTION_RELEASE_REVIEW"} onClick={() => report(act(authorizeRelease, { id: cur.id, validFor: valid || `Press 2 · ${cur.poRef ?? "n/a"}` }), "Released to production.")}><PackageCheck size={18} />Release to production</Btn>
                    </div>
                  ) : <p className="mt-4 border-t border-line-2 pt-4 text-sm text-mute">Only the production release authority can release. {cur.status === "PRODUCTION_PREPARATION" ? "Add the press file from the order page to move this forward." : "They have been notified."}</p>}
                </Panel>
              )}
            </div>
          )}
        </section>
      )}

      <section className="mb-8">
        <SectionTitle aside={<label className="flex items-center gap-2 text-sm whitespace-nowrap text-mute">Download purpose<Select value={purpose} create={{ label: "purpose", needsText: true, onCreate: (t) => { const v = purposes.add(t); if (v) setPurpose(v); } }} onChange={(e) => setPurpose(e.target.value)} className="h-9 w-40">{purposes.options.map((o) => <option key={o}>{o}</option>)}</Select></label>}>Released to production</SectionTitle>
        {released.length === 0 ? <Panel><Empty title="No releases yet" /></Panel> : (
          <div className="grid gap-4">
            {released.map((r) => r.releases.slice().reverse().map((rel) => {
              const verified = sha256(JSON.stringify(manifestOf(r, rel))) === rel.manifestHash;
              const on = rel.status === "RELEASED";
              return (
                <Panel key={rel.id} className={cn("p-5", !on && "bg-sheet/60")}>
                  <div className="flex flex-wrap items-start gap-4">
                    <Thumb r={r} className="w-28 shrink-0" />
                    <div className="min-w-[240px] flex-1">
                      <p className="flex flex-wrap items-center gap-2"><Link href={`/orders/${r.id}`} className="text-lg font-bold hover:underline">{r.title}</Link><Chip tone={on ? "green" : "magenta"}>{on ? "Active release" : "Withdrawn"}</Chip></p>
                      <p className="mt-0.5 text-sm text-mute"><span className="font-mono">{rel.id}</span> · from proof v{rel.versionN} · {rel.authorizedByName} · {fmtDateTime(rel.at)} · valid for {rel.validFor}</p>
                      <p className={cn("mt-1 flex items-center gap-1.5 text-xs font-semibold", verified ? "text-green" : "text-magenta")}>{verified ? <CircleCheck size={14} /> : <ShieldAlert size={14} />}Manifest {verified ? "verified" : "does not match"}: <span className="font-mono">{short(rel.manifestHash, 10)}</span></p>
                      {rel.revokedReason && <p className="mt-1.5 text-sm font-medium text-magenta">Withdrawn: {rel.revokedReason}</p>}
                    </div>
                    <div className="flex gap-2">
                      <Btn size="sm" onClick={() => downloadText(`manifest-${rel.id}.json`, JSON.stringify({ ...manifestOf(r, rel), manifestSha256: rel.manifestHash }, null, 2))}><FileJson size={15} />Manifest</Btn>
                      {canAuth && on && <Btn size="sm" v="danger" onClick={() => { setWd(rel); setWhy(""); setArt(false); }}>Withdraw</Btn>}
                    </div>
                  </div>
                  <ul className="mt-4 divide-y divide-line-2 rounded-lg ring-1 ring-line">
                    {rel.artifacts.map((f) => (
                      <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm"><PackageCheck size={17} className="text-violet" /><span className="min-w-0 flex-1"><b className="block truncate">{f.filename}</b><span className="font-mono text-xs text-mute">{short(f.sha256, 14)}</span></span>
                        {can(user, "release:download") && <Btn size="sm" v={on ? "primary" : "secondary"} onClick={() => { const res = act(recordDownload, { id: r.id, releaseId: rel.id, artifactId: f.id, purpose }); if (report(res, "Download logged.") && res.ok) downloadText(`${f.filename}.verify.txt`, `MOCK-UP: the real system streams the file bytes.\nFile: ${f.filename}\nSHA-256: ${f.sha256}\nRelease: ${rel.id}\nManifest: ${rel.manifestHash}\n`); }}><Download size={15} />Download</Btn>}
                      </li>
                    ))}
                  </ul>
                </Panel>
              );
            }))}
          </div>
        )}
      </section>

      <section>
        <SectionTitle>Download log</SectionTitle>
        <Panel className="overflow-x-auto scroll-thin">
          {downloads.length === 0 ? <Empty title="No downloads yet" /> : (
            <table className="w-full min-w-[640px] text-left text-sm"><thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["When", "Who", "File", "Hash", "Purpose"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line-2">{downloads.map((d) => <tr key={d.id}><td className="px-4 py-2.5 whitespace-nowrap">{fmtDateTime(d.at)}</td><td className="px-4 py-2.5">{d.byName}</td><td className="px-4 py-2.5">{d.filename}<span className="block font-mono text-xs text-mute">{d.req.id}</span></td><td className="px-4 py-2.5 font-mono text-xs">{short(d.sha256, 10)}</td><td className="px-4 py-2.5">{d.purpose}</td></tr>)}</tbody></table>
          )}
        </Panel>
      </section>

      <Modal open={!!wd} onClose={() => setWd(null)} title="Withdraw this release" sub="Stops downloads immediately. Production must not use files from a withdrawn release.">
        <Field label="Reason" hint="At least 10 characters.">{(id) => <Textarea id={id} value={why} onChange={(e) => setWhy(e.target.value)} autoFocus />}</Field>
        <Checkbox className="mt-4" checked={art} onChange={setArt} hint="That needs a new proof, QA and customer approval. Leave unticked if only the press file was wrong."><b>The artwork itself must change</b></Checkbox>
        <div className="mt-5 flex justify-end gap-2"><Btn onClick={() => setWd(null)}>Back</Btn><Btn v="danger" onClick={() => { const rq = db.requests.find((x) => x.releases.some((l) => l.id === wd!.id))!; if (report(act(withdrawRelease, { id: rq.id, releaseId: wd!.id, reason: why, artworkChanges: art }), "Release withdrawn. Production and prepress notified.")) setWd(null); }}>Withdraw release</Btn></div>
      </Modal>
    </>
  );
}
export default function Page() { return <Suspense><ReleasePage /></Suspense>; }
