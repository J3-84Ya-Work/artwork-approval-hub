"use client";
import { ArrowDown, ArrowRight, ArrowUp, Plus, Route, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { fmtMobile } from "@/components/Login";
import { AddCustomerModal } from "@/components/Quick";
import { Avatar, Btn, Checkbox, Chip, DatePicker, Dropdown, Empty, Field, Input, Modal, Notice, PageHead, Panel, RadioCards, Select, SectionTitle, Stepper, Switch, report } from "@/components/ui";
import { chainOf, modeOf, STEP_LABELS } from "@/lib/chain";
import { addContact, delegate, revokeDelegation, setApprovalRule, setChannels, setContact, setShowEffort } from "@/lib/engine";
import type { ApprovalMode, ApprovalStep } from "@/lib/types";
import { fmtDate } from "@/lib/format";
import { useList } from "@/lib/lists";
import { can } from "@/lib/perm";
import { act, useApp } from "@/lib/store";

const inDays = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);

export default function Contacts() {
  const app = useApp();
  const [pick, setPick] = useState(""); const [add, setAdd] = useState(false); const [del, setDel] = useState(false);
  const [f, setF] = useState({ name: "", mobile: "", email: "", canApprove: true });
  const [d, setD] = useState({ toId: "", until: inDays(7), reason: "" });
  const [chd, setChd] = useState<{ cid: string; whatsapp: boolean; groupOn: boolean; group: string } | null>(null);
  const [rule, setRule] = useState(false); const [rd, setRd] = useState<{ mode: ApprovalMode; n: number; steps: ApprovalStep[]; hours: number; fwd: boolean }>({ mode: "ANY", n: 1, steps: [], hours: 24, fwd: true });
  const [cm, setCm] = useState<string | null>(null); const [stepFor, setStepFor] = useState<number | null>(null); // typed in a dropdown with no match yet; which chain step a new contact is for
  const stepNames = useList("stepName", STEP_LABELS);
  if (!app) return null;
  const { db, user } = app;
  const manage = can(user, "contacts:manage");
  if (user.role !== "CUSTOMER" && !manage) return <Panel><Empty title="Not available for your role" /></Panel>;
  const list = user.role === "CUSTOMER" ? db.customers.filter((c) => c.id === user.customerId) : db.customers.filter((c) => user.role === "ADMIN" || user.role === "OWNER" || user.customerIds?.includes(c.id));
  const cust = list.find((c) => c.id === pick) ?? list[0];
  if (!cust) return null;
  const people = db.users.filter((u) => u.customerId === cust.id);
  const now = new Date().toISOString();
  const delegs = db.delegations.filter((x) => x.customerId === cust.id && !x.revokedAt && x.until > now);
  const approvers = people.filter((p) => p.canApprove && p.active !== false);
  const colleagues = people.filter((p) => p.id !== user.id && p.active !== false);
  const canDelegate = user.role === "CUSTOMER" && user.canApprove;
  const mode = modeOf(cust); const chain = chainOf(cust);
  const fromCust = { cid: cust.id, whatsapp: !!cust.notify?.whatsapp, groupOn: !!cust.notify?.group, group: cust.notify?.group ?? "" };
  const ch = chd?.cid === cust.id ? chd : fromCust; const chDirty = ch.whatsapp !== fromCust.whatsapp || ch.groupOn !== fromCust.groupOn || (ch.groupOn && ch.group.trim() !== fromCust.group);
  const openRule = () => {
    const start = chain.length ? chain : approvers.slice(0, 2).map((p, i) => ({ userId: p.id, label: STEP_LABELS[i] }));
    setRd({ mode: mode === "ANY" ? "SEQUENTIAL" : mode, n: cust.approvalsRequired, steps: start, hours: cust.handoverHours || 24, fwd: cust.handoverHours ? true : mode === "ANY" });
    setRule(true);
  };
  const editStep = (i: number, p: Partial<ApprovalStep>) => setRd({ ...rd, steps: rd.steps.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const moveStep = (i: number, to: number) => { const st = [...rd.steps]; [st[i], st[to]] = [st[to], st[i]]; setRd({ ...rd, steps: st }); };
  const free = approvers.filter((p) => !rd.steps.some((s) => s.userId === p.id));

  return (
    <>
      <PageHead title={user.role === "CUSTOMER" ? "People and approvals" : "Customer contacts"} sub="Who can sign in, who can approve, and who is covering for whom. Customers sign in with their registered mobile number."
        actions={<>{canDelegate && <Btn onClick={() => { setD({ toId: colleagues[0]?.id ?? "", until: inDays(7), reason: "" }); setDel(true); }}>Delegate my approvals</Btn>}{manage && <Btn v="primary" onClick={() => setAdd(true)}><UserPlus size={16} />Add contact</Btn>}</>} />
      {(list.length > 1 || manage) && <div className="mb-5 max-w-xs"><Select aria-label="Customer" value={cust.id} create={manage ? { label: "customer", onCreate: (t) => setCm(t) } : undefined} onChange={(e) => setPick(e.target.value)}>{list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>}

      <Panel className="mb-6 p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-[240px] flex-1">
            <p className="font-bold">{cust.name}: {mode === "ANY" ? `${cust.approvalsRequired} ${cust.approvalsRequired === 1 ? "approval" : "approvals"} needed for each proof` : mode === "PARALLEL" ? `all ${chain.length} must approve, in any order` : `${chain.length} approvals, one after another`}</p>
            <p className="mt-0.5 text-sm text-mute">{mode === "ANY" ? (cust.approvalsRequired > 1 ? "A proof is approved only after that many different approvers sign off. Any rejection or change request stops it straight away." : "One approver is enough. Switch to a named chain when Legal, Marketing or Purchase must each agree.") : mode === "PARALLEL" ? "Everyone on the chain gets the proof at the same time. Any rejection or change request stops it and tells the others why." : "Each person gets the proof only after the one before has approved. A rejection stops it and tells everyone why."}</p>
          </div>
          {manage ? <Btn onClick={openRule}><Route size={16} />Change approval rule</Btn> : <Chip tone="cyan">Set by your sales contact</Chip>}
        </div>
        {chain.length > 0 && (
          <ol className="mt-4 flex flex-wrap items-center gap-2" aria-label="Approval chain">
            {chain.map((s, i) => { const p = db.users.find((u) => u.id === s.userId); return (
              <li key={s.userId} className="flex items-center gap-2">
                {i > 0 && mode === "SEQUENTIAL" && <ArrowRight size={15} className="text-mute" aria-hidden />}
                <span className="flex items-center gap-2 rounded-full bg-plate py-1 pr-3.5 pl-1 text-sm">{p && <Avatar u={p} size={26} />}<b>{s.label}</b><span className="text-mute">{p?.name}</span></span>
              </li>); })}
          </ol>
        )}
        {manage && <div className="mt-4 border-t border-line-2 pt-4"><Switch checked={!!cust.showEffort} onChange={(v) => report(act(setShowEffort, { customerId: cust.id, on: v }), v ? `${cust.name} can now see the hours invested.` : "Hours are hidden from them again.")} hint="A small card on their overview: hours so far, orders, and the share that went on changes.">Show {cust.name} the hours we invest in their artwork</Switch></div>}
        {!!cust.handoverHours && mode !== "ANY" && <p className="mt-3 text-[13px] text-mute">If someone is silent for {cust.handoverHours} hours they get a reminder. After {cust.handoverHours * 2} hours the proof is also forwarded to the next person and your account manager.</p>}
      </Panel>

      {manage && (
        <Panel className="mb-6 p-5">
          <p className="font-bold">How we reach {cust.name}</p>
          <p className="mt-0.5 mb-4 text-sm text-mute">Email always goes out. Add WhatsApp for people who live in it.</p>
          <div className="grid gap-4">
            <Switch checked={ch.whatsapp} onChange={(v) => setChd({ ...ch, whatsapp: v })} hint="Each approver also gets the review link on their own number.">Send on WhatsApp too</Switch>
            <Switch checked={ch.groupOn} onChange={(v) => setChd({ ...ch, groupOn: v })} hint="Posts the link in their approvals group, where their account managers already chat.">Post in a WhatsApp group</Switch>
            {ch.groupOn && (
              <div className="grid gap-3 sm:ml-[52px]">
                <Field label="Group name">{(id) => <Input id={id} className="max-w-sm" value={ch.group} onChange={(e) => setChd({ ...ch, group: e.target.value })} placeholder={`${cust.name} approvals`} />}</Field>
                <Notice tone="yellow" title="Not an official WhatsApp feature">WhatsApp does not let software post into groups. It needs one Lumen Press WhatsApp number logged in on a laptop, with a robot typing the link into the group. To be agreed with the marketing team before we promise it. One-to-one messages do not need this.</Notice>
              </div>
            )}
          </div>
          <div className="mt-4"><Btn v="primary" disabled={!chDirty} onClick={() => { if (report(act(setChannels, { customerId: cust.id, whatsapp: ch.whatsapp, group: ch.groupOn ? ch.group : undefined }), "Channels saved.")) setChd(null); }}>Save channels</Btn></div>
        </Panel>
      )}

      <Panel className="mb-6 overflow-x-auto scroll-thin">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="border-b border-line bg-plate/60 text-[13px] text-mute"><tr>{["Person", "Mobile", "Role", "Cover", manage ? "" : null].filter((h) => h !== null).map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line-2">
            {people.map((p) => {
              const out = delegs.find((x) => x.fromId === p.id); const inn = delegs.filter((x) => x.toId === p.id);
              return (
                <tr key={p.id} className={p.active === false ? "opacity-55" : ""}>
                  <td className="px-4 py-3"><div className="flex items-center gap-3"><Avatar u={p} size={32} /><span><b className="block">{p.name}{p.id === user.id && <span className="ml-1.5 text-xs font-medium text-mute">you</span>}</b><span className="text-xs text-mute">{p.email}</span></span></div></td>
                  <td className="px-4 py-3 font-mono text-xs">{p.mobile ? `+91 ${fmtMobile(p.mobile)}` : "—"}</td>
                  <td className="px-4 py-3">{p.active === false ? <Chip tone="ink">Switched off</Chip> : <Chip tone={p.canApprove ? "green" : "cyan"}>{p.canApprove ? "Approver" : "Reviewer"}</Chip>}</td>
                  <td className="px-4 py-3 text-xs text-ink-3">{out && <p>Delegated to <b>{out.toName}</b> until {fmtDate(out.until)}</p>}{inn.map((x) => <p key={x.id}>Acting for <b>{x.fromName}</b> until {fmtDate(x.until)}</p>)}{!out && !inn.length && <span className="text-mute">—</span>}</td>
                  {manage && (
                    <td className="px-4 py-3"><div className="flex flex-wrap justify-end gap-1.5">
                      <Btn size="sm" onClick={() => report(act(setContact, { userId: p.id, canApprove: !p.canApprove }), p.canApprove ? `${p.name} is now a reviewer.` : `${p.name} can now approve.`)} disabled={p.active === false}>{p.canApprove ? "Make reviewer" : "Make approver"}</Btn>
                      <Btn size="sm" v={p.active === false ? "secondary" : "danger"} onClick={() => report(act(setContact, { userId: p.id, active: p.active === false }), p.active === false ? `${p.name} can sign in again.` : `${p.name} can no longer sign in.`)}>{p.active === false ? "Switch on" : "Switch off"}</Btn>
                    </div></td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Panel>

      <SectionTitle>Active delegations</SectionTitle>
      <Panel>
        {delegs.length === 0 ? <Empty title="Nobody is covering for anyone" body={canDelegate ? "When you are away, delegate your approvals to a colleague for up to 31 days." : "Approvers can delegate to a colleague when they are away. Every decision made on someone’s behalf is recorded as such."} /> : (
          <ul className="divide-y divide-line-2">{delegs.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-sm"><span className="min-w-[240px] flex-1"><b>{x.fromName}</b> → <b>{x.toName}</b> until {fmtDate(x.until)}<span className="block text-xs text-mute">{x.reason} · {x.id}</span></span>
              {(x.fromId === user.id || manage) && <Btn size="sm" v="danger" onClick={() => report(act(revokeDelegation, { id: x.id }), "Delegation ended.")}>End now</Btn>}</li>
          ))}</ul>
        )}
      </Panel>
      {approvers.length < cust.approvalsRequired && <div className="mt-4"><Notice tone="magenta" title="Not enough approvers">This company needs {cust.approvalsRequired} approvers but has {approvers.length}. Proofs cannot be fully approved until another is added.</Notice></div>}

      <Modal wide open={rule} onClose={() => setRule(false)} title={`Approval rule for ${cust.name}`} sub="Decide who must approve each proof and in what order. It applies to proofs decided from now on.">
        <div className="grid gap-5">
          <RadioCards label="How approvals work" cols={3} value={rd.mode === "ANY" ? "ANY" : rd.mode} onChange={(v) => setRd({ ...rd, mode: v })}
            options={[{ id: "ANY", label: "Any approvers", desc: "Any N people from the company." }, { id: "PARALLEL", label: "All at once", desc: "Named people, same time." }, { id: "SEQUENTIAL", label: "One after another", desc: "Legal, then Marketing, then Purchase." }]} />
          {rd.mode === "ANY" ? (
            <Field label="Approvals needed for each proof" hint={`${cust.name} has ${approvers.length} active approver${approvers.length === 1 ? "" : "s"}.`}>{(id) => <Stepper id={id} label="Approvals needed" value={rd.n} min={1} max={Math.min(3, Math.max(1, approvers.length))} onChange={(n) => setRd({ ...rd, n })} />}</Field>
          ) : (
            <div className="grid gap-2.5">
              <p className="text-[13px] font-semibold">{rd.mode === "SEQUENTIAL" ? "Steps, first to last" : "Steps"}</p>
              {rd.steps.map((s, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-xl bg-plate p-2.5 sm:grid-cols-[150px_1fr_auto]">
                  <Dropdown aria-label={`Step ${i + 1} name`} value={s.label} create={{ label: "step name", needsText: true, onCreate: (t) => { const v = stepNames.add(t); if (v) editStep(i, { label: v }); } }} onChange={(v) => editStep(i, { label: v })} options={[...new Set([s.label, ...stepNames.options])].map((l) => ({ value: l, label: l }))} />
                  <Dropdown aria-label={`Step ${i + 1} person`} value={s.userId} create={{ label: "contact", onCreate: (t) => { setStepFor(i); setF({ name: /\d/.test(t) ? "" : t, mobile: /\d/.test(t) ? t : "", email: "", canApprove: true }); setAdd(true); } }} onChange={(v) => editStep(i, { userId: v })}
                    options={approvers.filter((p) => p.id === s.userId || !rd.steps.some((x) => x.userId === p.id)).map((p) => ({ value: p.id, label: p.name, hint: p.email, icon: <Avatar u={p} size={22} /> }))} />
                  <div className="col-span-full flex justify-end gap-1 sm:col-span-1">
                    {rd.mode === "SEQUENTIAL" && <><Btn size="sm" v="ghost" aria-label={`Move step ${i + 1} up`} disabled={i === 0} onClick={() => moveStep(i, i - 1)}><ArrowUp size={15} /></Btn><Btn size="sm" v="ghost" aria-label={`Move step ${i + 1} down`} disabled={i === rd.steps.length - 1} onClick={() => moveStep(i, i + 1)}><ArrowDown size={15} /></Btn></>}
                    <Btn size="sm" v="ghost" aria-label={`Remove step ${i + 1}`} disabled={rd.steps.length <= 2} onClick={() => setRd({ ...rd, steps: rd.steps.filter((_, j) => j !== i) })}><Trash2 size={15} /></Btn>
                  </div>
                </div>
              ))}
              <div><Btn size="sm" disabled={!free.length || rd.steps.length >= 6} onClick={() => setRd({ ...rd, steps: [...rd.steps, { userId: free[0].id, label: STEP_LABELS.find((l) => !rd.steps.some((s) => s.label === l)) ?? "Approver" }] })}><Plus size={15} />Add a step</Btn>{!free.length && <span className="ml-3 text-[13px] text-mute">Everyone who can approve is already on the chain. Add a contact first.</span>}</div>
              <Switch checked={rd.fwd} onChange={(v) => setRd({ ...rd, fwd: v })} hint="They get a reminder after this long. After twice as long, the proof is also forwarded to the next person and your account manager.">Chase approvers who go quiet</Switch>
              {rd.fwd && <Field label="Wait this long before the reminder">{(id) => <Stepper id={id} label="Hours before reminder" unit="h" value={rd.hours} min={1} max={240} step={4} className="max-w-48" onChange={(hours) => setRd({ ...rd, hours })} />}</Field>}
            </div>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-2"><Btn onClick={() => setRule(false)}>Back</Btn><Btn v="primary" onClick={() => { if (report(act(setApprovalRule, { customerId: cust.id, mode: rd.mode, n: rd.n, steps: rd.steps, handoverHours: rd.mode !== "ANY" && rd.fwd ? rd.hours : 0 }), "Approval rule saved.")) setRule(false); }}>Save rule</Btn></div>
      </Modal>

      <Modal open={add} onClose={() => setAdd(false)} title={`Add a contact at ${cust.name}`} sub="They can sign in straight away with this mobile number. No code is sent.">
        <div className="grid gap-4">
          <Field label="Full name">{(id) => <Input id={id} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />}</Field>
          <Field label="Mobile number" hint="10 digits, starting 6 to 9. Each number can belong to one person.">{(id) => <Input id={id} inputMode="tel" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} placeholder="98765 43210" />}</Field>
          <Field label="Email (for notifications)">{(id) => <Input id={id} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
          <Checkbox checked={f.canApprove} onChange={(v) => setF({ ...f, canApprove: v })} hint="Reviewers can view and pin comments but cannot decide."><b>Can approve proofs</b></Checkbox>
        </div>
        <div className="mt-5 flex justify-end gap-2"><Btn onClick={() => setAdd(false)}>Back</Btn><Btn v="primary" onClick={() => { const res = act(addContact, { customerId: cust.id, ...f }); if (report(res, `${f.name} added.`) && res.ok) { setAdd(false); if (stepFor !== null) editStep(stepFor, { userId: res.value }); setStepFor(null); setF({ name: "", mobile: "", email: "", canApprove: true }); } }}>Add contact</Btn></div>
      </Modal>

      <Modal open={del} onClose={() => setDel(false)} title="Delegate my approvals" sub="Your colleague can approve or reject on your behalf. Their decisions are recorded as made for you.">
        <div className="grid gap-4">
          <Field label="Colleague">{(id) => <Select id={id} value={d.toId} onChange={(e) => setD({ ...d, toId: e.target.value })}>{colleagues.map((p) => <option key={p.id} value={p.id}>{p.name}{p.canApprove ? "" : " (reviewer)"}</option>)}</Select>}</Field>
          <Field label="Until" hint="Up to 31 days.">{(id) => <DatePicker id={id} value={d.until} min={inDays(0)} max={inDays(31)} onChange={(v) => setD({ ...d, until: v })} />}</Field>
          <Field label="Reason">{(id) => <Input id={id} value={d.reason} onChange={(e) => setD({ ...d, reason: e.target.value })} placeholder="On leave" />}</Field>
        </div>
        <div className="mt-5 flex justify-end gap-2"><Btn onClick={() => setDel(false)}>Back</Btn><Btn v="primary" onClick={() => { if (report(act(delegate, d), "Delegation started.")) setDel(false); }}>Start delegation</Btn></div>
      </Modal>
      <AddCustomerModal open={cm !== null} name={cm ?? ""} onClose={() => setCm(null)} onCreated={(id) => setPick(id)} />
    </>
  );
}
