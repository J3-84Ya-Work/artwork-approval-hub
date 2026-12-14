// Demo data. Everything here is SAMPLE content: fictional customers, generated hashes of placeholder strings.
// It is produced by replaying the real engine actions so the audit chain, versions and metrics are consistent.
import { REASONS } from "./reasons";
import * as E from "./engine";
import { sha256 } from "./sha256";
import { DEFAULT_SLA } from "./sla";
import type { Ctx, DB, DecisionKind, Request, Status, User } from "./types";

export const SEED_USERS: User[] = [
  { id: "u-aarav", name: "Aarav Nair", role: "CUSTOMER", title: "Approver · Greenleaf Organics", customerId: "c-green", hue: 152, mobile: "9000010001", email: "aarav@greenleaf.example", canApprove: true, active: true },
  { id: "u-priya", name: "Priya Kulkarni", role: "CUSTOMER", title: "Reviewer · Greenleaf Organics", customerId: "c-green", hue: 100, mobile: "9000010002", email: "priya@greenleaf.example", canApprove: false, active: true },
  { id: "u-ishita", name: "Ishita Rao", role: "CUSTOMER", title: "Approver · Kestrel Beverages", customerId: "c-kestrel", hue: 24, mobile: "9000020001", email: "ishita@kestrel.example", canApprove: true, active: true },
  { id: "u-tara", name: "Tara Menon", role: "CUSTOMER", title: "Approver · Marigold Wellness", customerId: "c-marigold", hue: 280, mobile: "9000030001", email: "tara@marigold.example", canApprove: true, active: true },
  { id: "u-dhruv", name: "Dhruv Menon", role: "CUSTOMER", title: "Approver · Marigold Wellness", customerId: "c-marigold", hue: 215, mobile: "9000030002", email: "dhruv@marigold.example", canApprove: true, active: true },
  { id: "u-farah", name: "Farah Qureshi", role: "CUSTOMER", title: "Approver · Marigold Wellness", customerId: "c-marigold", hue: 8, mobile: "9000030003", email: "farah@marigold.example", canApprove: true, active: true },
  { id: "u-riya", name: "Riya Kapoor", role: "SALES", title: "Account manager", customerIds: ["c-green", "c-kestrel", "c-marigold"], hue: 330 },
  { id: "u-dev", name: "Dev Patel", role: "PREPRESS", title: "Prepress operator", hue: 200 },
  { id: "u-meera", name: "Meera Iyer", role: "QA", title: "Prepress lead", hue: 265 },
  { id: "u-p1", name: "Aditi Joshi", role: "PREPRESS", title: "Prepress operator", hue: 340, bench: true },
  { id: "u-p2", name: "Rahul Verma", role: "PREPRESS", title: "Prepress operator", hue: 30, bench: true },
  { id: "u-p3", name: "Sneha Pillai", role: "PREPRESS", title: "Prepress operator", hue: 170, bench: true },
  { id: "u-p4", name: "Imran Sheikh", role: "PREPRESS", title: "Prepress operator", hue: 250, bench: true },
  { id: "u-p5", name: "Nikhil Rao", role: "PREPRESS", title: "Prepress operator", hue: 60, bench: true },
  { id: "u-sanjay", name: "Sanjay Rao", role: "RELEASE", title: "Production head", hue: 40 },
  { id: "u-kabir", name: "Kabir Shah", role: "PRODUCTION", title: "Press supervisor", hue: 10 },
  { id: "u-owner", name: "Kavita Deshmukh", role: "OWNER", title: "Owner", hue: 18 },
  { id: "u-neha", name: "Neha Sharma", role: "ADMIN", title: "System admin", hue: 290 },
  { id: "svc-prepflow", name: "PrepFlow connector (mock)", role: "SERVICE", title: "Integration account", hue: 0 },
];

const mk = (r: number) => () => { r |= 0; r = (r + 0x6d2b79f5) | 0; let t = Math.imul(r ^ (r >>> 15), 1 | r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

interface Spec {
  customer: string; title: string; product: string; brand: string; code?: string; ref?: string; target: Status;
  palette: [string, string]; size?: string; netContent?: string; dueDays: number; urgent?: boolean;
  decisions?: DecisionKind[]; omits?: string[][]; summaries?: string[]; comments?: string[]; startAgoH?: number; tailH?: number;
  downloads?: number; infoMsg?: string; holdReason?: string; partial?: boolean;
  email?: { from: string; subject: string; body: string };
  pins?: SeedPin[]; talk?: SeedTalk[];
}
/** a marked spot on a version: by = customer ("c"), QA lead ("qa") or prepress ("pp"); x, y, w, h are percent of the proof */
interface SeedPin { v: number; by: "c" | "qa" | "pp"; x: number; y: number; w?: number; h?: number; text: string }
/** a message on the order thread; v = posted once that version has been decided (0 = at the start); by = a user id or "cust" for the customer's first approver */
interface SeedTalk { v: number; by: string; text: string; internal?: boolean }

const SPECS: Spec[] = [
  { customer: "c-green", title: "Crunch Granola 400g carton", product: "Crunch Granola", brand: "Greenleaf", code: "GRN-CR-400", target: "CUSTOMER_APPROVAL_PENDING", palette: ["#1F7A4D", "#F2B705"], dueDays: 3, urgent: true,
    decisions: ["CHANGES_REQUESTED", "CHANGES_REQUESTED"], omits: [["netWeight"], ["barcode"], []],
    summaries: ["First proof from the supplied brief", "Added net weight statement to the front panel", "Barcode moved in from the fold, quiet zone restored"],
    comments: ["Net weight statement is missing on the front panel. It must be 400 g, bottom right.", "Net weight is there now, but the barcode touches the fold on the back."],
    pins: [{ v: 1, by: "c", x: 65, y: 64, w: 11, h: 5, text: "Net weight 400 g goes here, bottom right." }, { v: 2, by: "qa", x: 24, y: 55, w: 13, h: 14, text: "Quiet zone measured at 3.2 mm. Passes the barcode check." }, { v: 2, by: "c", x: 24, y: 55, w: 13, h: 14, text: "Barcode touches the fold. Please move it 5 mm in." }],
    talk: [{ v: 1, by: "u-riya", internal: true, text: "Aarav needs this approved today. Asked prepress to take it first." }, { v: 1, by: "u-meera", internal: true, text: "v2 will be checked against the 400 g spec sheet before it goes out." }, { v: 2, by: "cust", text: "Thanks for the quick turnaround on v2. One more thing on the barcode." }], tailH: 5 },
  { customer: "c-green", title: "Honey Bites 250g carton", product: "Honey Bites", brand: "Greenleaf", code: "GRN-HB-250", target: "PRODUCTION_RELEASE_REVIEW", palette: ["#C77700", "#1F7A4D"], dueDays: 2, netContent: "250 g",
    summaries: ["First proof from the supplied brief, reusing the approved 400 g layout"], pins: [{ v: 1, by: "qa", x: 17, y: 43, w: 20, h: 6, text: "Allergen statement matches the 400 g carton word for word." }],
    talk: [{ v: 1, by: "cust", text: "Approved. Please send the press file today, we are short of stock." }], tailH: 7 },
  { customer: "c-green", title: "Crunch Granola 750g carton", product: "Crunch Granola", brand: "Greenleaf", code: "GRN-CR-750", target: "PREPRESS_QUEUED", palette: ["#1F7A4D", "#F2B705"], dueDays: 6, netContent: "750 g",
    talk: [{ v: 0, by: "cust", text: "Same artwork as the 400 g, bigger pack. Please reuse the approved front panel." }], tailH: 3 },
  { customer: "c-green", title: "Festive gift box 2026", product: "Festive Gift Box", brand: "Greenleaf", ref: "GL-GIFT-26", target: "ITEM_MAPPING_PENDING", palette: ["#7A1F4D", "#F2B705"], dueDays: 9,
    talk: [{ v: 0, by: "u-riya", internal: true, text: "Waiting for Aarav's team to confirm the item code before prepress can start." }], tailH: 2 },
  { customer: "c-kestrel", title: "Citrus Fizz can sleeve 330ml", product: "Citrus Fizz", brand: "Kestrel", code: "KST-CAN-330", target: "PRODUCTION_RELEASED", palette: ["#E8590C", "#12805C"], dueDays: -2, netContent: "330 ml",
    decisions: ["CHANGES_REQUESTED", "CHANGES_REQUESTED"], omits: [["barcode"], ["netWeight"], []],
    summaries: ["First proof from the supplied brief", "Barcode restored on the back panel", "Net volume statement added, spot orange matched"], comments: ["Barcode is missing from the back.", "Volume statement is missing and the orange is too red."],
    pins: [{ v: 1, by: "c", x: 24, y: 55, w: 13, h: 14, text: "Barcode goes here." }, { v: 2, by: "c", x: 65, y: 64, w: 11, h: 5, text: "330 ml statement is gone." }], talk: [{ v: 2, by: "u-riya", internal: true, text: "Third round is the final one. Customer has promised a decision within the day." }], downloads: 2, tailH: 20 },
  { customer: "c-kestrel", title: "Cola Zero can sleeve 330ml", product: "Cola Zero", brand: "Kestrel", code: "KST-CAN-330Z", target: "INTERNAL_QA_REVIEW", palette: ["#222B3A", "#C4206F"], dueDays: 4, netContent: "330 ml",
    decisions: ["CHANGES_REQUESTED"], omits: [["netWeight"], []], summaries: ["First proof from the supplied brief", "Net volume restored; magenta reduced to the brand tint"], comments: ["Volume statement is missing and the magenta is too hot."],
    pins: [{ v: 1, by: "c", x: 65, y: 64, w: 11, h: 5, text: "Missing volume statement." }, { v: 2, by: "pp", x: 63, y: 63, w: 14, h: 7, text: "Volume statement restored at 9 pt, as on the other Kestrel sleeves." }], tailH: 2 },
  { customer: "c-kestrel", title: "Mango Fizz 1L label", product: "Mango Fizz", brand: "Kestrel", code: "KST-LBL-1L", target: "PREPRESS_IN_PROGRESS", palette: ["#F2A100", "#C4206F"], dueDays: 1, urgent: true, netContent: "1 L",
    decisions: ["CHANGES_REQUESTED"], omits: [["allergen"]], comments: ["Allergen advice is missing from the label."], pins: [{ v: 1, by: "c", x: 17, y: 43, w: 20, h: 6, text: "Allergen advice is required here." }],
    talk: [{ v: 1, by: "u-riya", internal: true, text: "Urgent: the bottling line is booked on Friday." }], tailH: 6 },
  { customer: "c-kestrel", title: "Lime Soda can sleeve 330ml", product: "Lime Soda", brand: "Kestrel", code: "KST-CAN-330L", target: "CUSTOMER_APPROVAL_PENDING", palette: ["#4C9A2A", "#0A7EA8"], dueDays: -1, netContent: "330 ml",
    decisions: ["CHANGES_REQUESTED"], omits: [["barcode"], []], summaries: ["First proof from the supplied brief", "Barcode added to the back panel"], comments: ["There is no barcode on the back."],
    pins: [{ v: 1, by: "c", x: 24, y: 55, w: 13, h: 14, text: "Barcode is missing from here." }], talk: [{ v: 1, by: "u-riya", internal: true, text: "Overdue by a day. Following up with Ishita on v2 this afternoon." }], tailH: 30 },
  { customer: "c-marigold", title: "Calm Blend tea 60-bag carton", product: "Calm Blend", brand: "Marigold", ref: "MW-CALM-60", target: "NEEDS_INFORMATION", palette: ["#6B4BC4", "#F2B705"], dueDays: 8, infoMsg: "Which varnish finish should the gold leaf area use: spot UV or foil?", tailH: 10,
    talk: [{ v: 0, by: "cust", text: "Same look as the 30-bag pack but with the new 60-bag count." }] },
  { customer: "c-marigold", title: "Calm Blend tea 30-bag carton", product: "Calm Blend", brand: "Marigold", code: "MRG-BX-30", target: "PRODUCTION_PREPARATION", palette: ["#6B4BC4", "#F2B705"], dueDays: 3, netContent: "45 g",
    decisions: ["CHANGES_REQUESTED", "CHANGES_REQUESTED"], omits: [["allergen"], ["netWeight"], []], summaries: ["First proof from the supplied brief", "Allergen statement added", "Net weight restored, gold leaf area sharpened"],
    comments: ["Legal: the allergen statement is missing.", "Net weight vanished in the last version."], pins: [{ v: 1, by: "c", x: 17, y: 43, w: 20, h: 6, text: "Allergen statement is a legal requirement." }, { v: 2, by: "c", x: 65, y: 64, w: 11, h: 5, text: "Net weight is gone again." }],
    talk: [{ v: 2, by: "u-meera", internal: true, text: "QA now checks net weight, barcode and allergen together before anything leaves." }], tailH: 4 },
  { customer: "c-marigold", title: "Sleep Blend tea 60-bag carton", product: "Sleep Blend", brand: "Marigold", code: "MRG-BX-60", target: "CUSTOMER_REJECTED", palette: ["#243B6B", "#F2B705"], dueDays: 5, netContent: "90 g",
    decisions: ["CHANGES_REQUESTED", "REJECTED"], omits: [["netWeight"], []], summaries: ["First proof from the supplied brief", "Net weight restored"], comments: ["Net weight is missing.", "Wrong blue. Brand blue is PMS 281 C, this looks like 2728 C."],
    pins: [{ v: 2, by: "c", x: 56, y: 25, w: 24, h: 40, text: "This blue is wrong. See PMS 281 C in the brand book." }], talk: [{ v: 2, by: "u-riya", internal: true, text: "Asked Tara for the brand-book page so prepress can match the blue exactly." }], tailH: 8 },
  { customer: "c-marigold", title: "Chamomile tea 30-bag carton", product: "Chamomile", brand: "Marigold", code: "MRG-BX-30C", target: "CUSTOMER_APPROVAL_PENDING", palette: ["#C9A227", "#6B4BC4"], dueDays: 4, netContent: "45 g", partial: true,
    decisions: ["CHANGES_REQUESTED"], omits: [["allergen"], []], summaries: ["First proof from the supplied brief", "Allergen statement added for the nut-free line"], comments: ["Allergen statement is missing."],
    pins: [{ v: 1, by: "c", x: 17, y: 43, w: 20, h: 6, text: "Allergen statement belongs here." }], talk: [{ v: 2, by: "u-riya", internal: true, text: "Legal has approved. Marketing is next, then Purchase." }], tailH: 6 },
  { customer: "c-kestrel", title: "Orange Zest can sleeve 330ml", product: "Orange Zest", brand: "Kestrel", code: "KST-CAN-330O", target: "PREPRESS_QUEUED", palette: ["#EE7A00", "#222B3A"], dueDays: 7, netContent: "330 ml", tailH: 1,
    email: { from: "ishita@kestrel.example", subject: "Fwd: Orange Zest sleeve - new artwork", body: "Hi Riya, attaching the new Orange Zest artwork for the 330 ml can sleeve. Same size as Citrus Fizz. Please share a proof by next week.\n\nIshita" } },
  { customer: "c-marigold", title: "Herbal Mint tea 30-bag carton", product: "Herbal Mint", brand: "Marigold", code: "MRG-BX-30M", target: "ON_HOLD", palette: ["#1F7A4D", "#6B4BC4"], dueDays: 12, netContent: "45 g", holdReason: "Customer is revising the claims text.", tailH: 40 },
  { customer: "c-green", title: "Almond Butter jar wrap 300g", product: "Almond Butter", brand: "Greenleaf", code: "GRN-AB-300", target: "PRODUCTION_RELEASED", palette: ["#A8662B", "#1F7A4D"], dueDays: -3, netContent: "300 g", downloads: 1, tailH: 90 },
  { customer: "c-kestrel", title: "Ginger Ale can sleeve 330ml", product: "Ginger Ale", brand: "Kestrel", code: "KST-CAN-330G", target: "PRODUCTION_RELEASED", palette: ["#B8860B", "#222B3A"], dueDays: -4, netContent: "330 ml",
    decisions: ["CHANGES_REQUESTED", "REJECTED"], omits: [["barcode"], ["netWeight"], []],
    summaries: ["First proof from the supplied brief", "Barcode restored on the back panel", "Net weight added and the brand gold corrected"],
    comments: ["Barcode is missing from the back panel.", "Net weight is gone now and the gold looks too brown. Brand gold is PMS 1245 C."],
    pins: [{ v: 1, by: "c", x: 24, y: 55, w: 13, h: 14, text: "Barcode is missing." }, { v: 2, by: "c", x: 56, y: 25, w: 24, h: 40, text: "This gold is too brown. Use PMS 1245 C." }], talk: [{ v: 2, by: "u-meera", internal: true, text: "Gold now matched to PMS 1245 C on a drawdown. Net weight back at 9 pt." }], downloads: 2, tailH: 130 },
  { customer: "c-marigold", title: "Green Tea 25-bag carton", product: "Green Tea", brand: "Marigold", code: "MRG-BX-25", target: "PRODUCTION_RELEASED", palette: ["#2F7D5B", "#F2B705"], dueDays: -5, netContent: "40 g", downloads: 1, tailH: 160 },

];

const ITEMS = [
  ["KST-CAN-330B", "Berry Blast can sleeve 330ml", "c-kestrel"],
  ["GRN-CR-400", "Crunch Granola 400g carton", "c-green"], ["GRN-CR-750", "Crunch Granola 750g carton", "c-green"], ["GRN-HB-250", "Honey Bites 250g carton", "c-green"],
  ["GRN-AB-300", "Almond Butter jar wrap 300g", "c-green"], ["GRN-GB-26", "Festive gift box 2026", "c-green"],
  ["KST-CAN-330", "Citrus Fizz can sleeve 330ml", "c-kestrel"], ["KST-CAN-330Z", "Cola Zero can sleeve 330ml", "c-kestrel"], ["KST-CAN-330L", "Lime Soda can sleeve 330ml", "c-kestrel"],
  ["KST-CAN-330G", "Ginger Ale can sleeve 330ml", "c-kestrel"], ["KST-CAN-330O", "Orange Zest can sleeve 330ml", "c-kestrel"], ["KST-LBL-1L", "Mango Fizz 1L label", "c-kestrel"],
  ["MRG-BX-60", "Sleep Blend tea 60-bag carton", "c-marigold"], ["MRG-BX-30", "Calm Blend tea 30-bag carton", "c-marigold"], ["MRG-BX-30M", "Herbal Mint tea 30-bag carton", "c-marigold"],
  ["MRG-BX-25", "Green Tea 25-bag carton", "c-marigold"], ["MRG-BX-60C", "Calm Blend tea 60-bag carton", "c-marigold"], ["MRG-BX-30C", "Chamomile tea 30-bag carton", "c-marigold"],
] as const;

function emptyDB(): DB {
  return {
    customers: [
      { id: "c-green", name: "Greenleaf Organics", erpCode: "C10021", approvalsRequired: 1, domain: "greenleaf.example" },
      { id: "c-kestrel", name: "Kestrel Beverages", erpCode: "C10044", approvalsRequired: 1, domain: "kestrel.example" },
      { id: "c-marigold", name: "Marigold Wellness", erpCode: "C10087", approvalsRequired: 3, domain: "marigold.example", mode: "SEQUENTIAL", handoverHours: 24,
        chain: [{ userId: "u-tara", label: "Legal" }, { userId: "u-dhruv", label: "Marketing" }, { userId: "u-farah", label: "Purchase" }] },
    ],
    users: SEED_USERS, items: ITEMS.map(([code, description, customerId]) => ({ code, description, customerId })),
    requests: [], audit: [], events: [], mail: [], delegations: [], sla: structuredClone(DEFAULT_SLA), discovery: {}, erp: { lastSync: new Date().toISOString(), status: "OK" }, counters: { request: 41, id: 0 }, printer: { online: true },
  };
}

const PATH_USER = (db: DB, id: string) => db.users.find((u) => u.id === id)!;
export const mockFile = (key: string, ext = "pdf") => ({ sha256: sha256(`demo-bytes:${key}`), size: 1_400_000 + (parseInt(sha256(key).slice(0, 5), 16) % 6_000_000), mime: ext === "pdf" ? "application/pdf" : "application/zip" });

/** Drive one request through the real engine until it reaches `target`. Returns elapsed ms. */
const PROC_SETS = [["Offset printing", "Aqueous varnish", "Die cutting", "Gluing"], ["Offset printing", "Hot foil", "Embossing", "Die cutting"], ["Digital printing", "Lamination", "Die cutting"], ["Offset printing", "Spot UV", "Window patching", "Gluing"]];
const OPS = ["u-dev", "u-p1", "u-p2", "u-p3", "u-p4", "u-p5"];
function build(db: DB, s: Spec, startMs: number, seedNo: number): number {
  const rnd = mk(seedNo * 7919 + 13);
  let t = startMs;
  const ctx = (uid: string, minH = 1.5, spanH = 3): Ctx => { t += (minH + rnd() * spanH) * 3600_000; return { actor: PATH_USER(db, uid), now: new Date(t).toISOString() }; };
  const cust = db.users.find((u) => u.role === "CUSTOMER" && u.customerId === s.customer);
  const actorFor = s.code ? PATH_USER(db, "u-riya") : cust ?? PATH_USER(db, "u-riya");
  const c0: Ctx = { actor: actorFor, now: new Date(t).toISOString() };
  const dueISO = new Date(Date.now() + s.dueDays * 86400_000).toISOString();
  const srcName = `${s.product.replace(/\s+/g, "_")}_brief.zip`;
  const make = s.email ? (d: Parameters<typeof E.createRequest>[2]) => E.createFromEmail(db, c0, { ...d, ...s.email! }) : (d: Parameters<typeof E.createRequest>[2]) => E.createRequest(db, c0, d);
  const id = make({
    customerId: s.customer, title: s.title, brand: s.brand, product: s.product, customerRef: s.ref, itemCode: s.code, due: dueISO, priority: s.urgent ? "URGENT" : "NORMAL",
    palette: s.palette, poRef: `PO-${4400 + seedNo * 13}`, processes: PROC_SETS[seedNo % PROC_SETS.length],
    spec: { size: s.size ?? "230 × 330 × 80 mm", substrate: "350 gsm FBB", process: "Offset 4C + 1 spot", colors: "CMYK + 1 Pantone", finish: "Matt aqueous varnish", netContent: s.netContent ?? "400 g", barcode: "EAN-13", notes: "" },
    sources: [{ name: srcName, ...mockFile(srcName + seedNo, "zip") }],
  });
  const r = () => E.getReq(db, id);
  const OP = OPS[seedNo % OPS.length]; // spread the demo work across the prepress team
  const loopTarget = s.target === "ON_HOLD" ? "PREPRESS_QUEUED" : s.target;
  // a pending-approval target must still pass through earlier rounds that ended in a decision
  const FRESH = ["INTERNAL_QA_REVIEW", "CUSTOMER_APPROVAL_PENDING"]; // these need a version that has not been decided yet
  const stop = () => r().status === loopTarget && r().versions.length >= (s.decisions?.length ?? 0) + (FRESH.includes(loopTarget) ? 1 : 0);
  // marked spots and the order thread, replayed through the real engine at the moment they would have happened
  const custUser = () => db.users.find((u) => u.customerId === s.customer && u.canApprove)!;
  const posted = new Set<number>();
  const addPins = (by: "c" | "qa" | "pp", v: number, uid: string) => { const vid = r().versions[v - 1]?.id; if (!vid) return; for (const p of s.pins ?? []) if (p.by === by && p.v === v) E.addPin(db, ctx(uid, 0.1, 0.4), { id, versionId: vid, x: p.x, y: p.y, w: p.w, h: p.h, text: p.text }); };
  const say = (upTo: number) => (s.talk ?? []).forEach((m, i) => { if (m.v <= upTo && !posted.has(i)) { posted.add(i); E.addComment(db, ctx(m.by === "cust" ? custUser().id : m.by, 0.2, 0.6), { id, text: m.text, internal: !!m.internal }); } });
  say(0);
  if (s.target === "ITEM_MAPPING_PENDING") return t - startMs;
  if (s.target === "NEEDS_INFORMATION") { E.requestInfo(db, ctx("u-riya"), { id, message: s.infoMsg! }); return t - startMs; }
  if (!s.code) return t - startMs;
  for (let guard = 0; guard < 40 && !stop(); guard++) {
    const rq = r(); const n = rq.versions.length;
    switch (rq.status) {
      case "PREPRESS_QUEUED": case "CHANGES_REQUESTED": case "CUSTOMER_REJECTED": E.startPrepress(db, ctx(OP), { id }); break;
      case "PREPRESS_IN_PROGRESS": {
        const fn = `${s.product.replace(/\s+/g, "_")}_proof_v${n + 1}.pdf`;
        const c = ctx(OP, 2, 6);
        E.registerProof(db, c, { id, file: { name: fn, ...mockFile(`${id}-v${n + 1}`) }, summary: s.summaries?.[n] ?? (n ? "Revision per customer comments" : "First proof from the supplied brief"), source: "PREPFLOW", prepflowJobId: `PF-JOB-${1200 + seedNo * 17 + n}`, omit: s.omits?.[n] ?? [] });
        const v = rq.versions.at(-1)!;
        db.events.unshift({ id: `IE-S${seedNo}${n}`, externalEventId: `evt-${rq.id}-${n + 1}`, externalJobId: v.prepflowJobId!, erpItemCode: s.code!, fileType: "CUSTOMER_PROOF_PDF", filename: fn, size: v.size, sha256: v.sha256, revisionHint: `R0${n + 1}`, at: c.now, status: "ASSOCIATED", requestId: id, note: `Matched on item code ${s.code}.` });
        addPins("pp", n + 1, OP);
        break;
      }
      case "INTERNAL_QA_REVIEW": addPins("qa", n, "u-meera"); E.qaDecision(db, ctx("u-meera"), { id, versionId: rq.versions.at(-1)!.id, pass: true, checks: Object.fromEntries(E.QA_CHECKS.map((x) => [x, true])) }); break;
      case "CUSTOMER_APPROVAL_PENDING": {
        const d = s.decisions?.[n - 1] ?? "APPROVED";
        const approvers = db.users.filter((u) => u.customerId === s.customer && u.canApprove);
        const need = d === "APPROVED" ? db.customers.find((c) => c.id === s.customer)!.approvalsRequired : 1;
        addPins("c", n, custUser().id);
        for (let k = 0; k < need; k++) E.decide(db, ctx(approvers[k].id, 3, 12), { id, versionId: rq.versions.at(-1)!.id, decision: d, comment: d === "APPROVED" ? "Looks right. Approved." : s.comments?.[n - 1] ?? "Please revise.", reasons: d === "APPROVED" ? undefined : [REASONS[(seedNo + n) % 5], ...(n % 2 ? [] : [REASONS[(seedNo + n + 2) % 5]])] });
        say(n);
        break;
      }
      case "PRODUCTION_PREPARATION": {
        const fn = `${s.product.replace(/\s+/g, "_")}_PRESS_PDFX4.pdf`;
        E.registerArtifact(db, ctx("u-dev", 2, 4), { id, file: { name: fn, ...mockFile(`${id}-press`) }, transform: "PrepFlow · Print-ready PDF/X-4 + step & repeat", prepflowJobId: `PF-JOB-${1900 + seedNo}`, checks: Object.fromEntries(E.PROD_CHECKS.map((x) => [x, true])) });
        break;
      }
      case "PRODUCTION_RELEASE_REVIEW": E.authorizeRelease(db, ctx("u-sanjay"), { id, validFor: `Press 2 · PO-${4400 + seedNo * 13}` }); break;
      default: return t - startMs;
    }
  }
  if (r().status === "CUSTOMER_APPROVAL_PENDING") addPins("c", r().versions.length, custUser().id);
  if (s.partial) E.decide(db, ctx(db.users.find((u) => u.customerId === s.customer && u.canApprove)!.id, 3, 10), { id, versionId: r().versions.at(-1)!.id, decision: "APPROVED", comment: "Brand side is happy." });
  say(99);
  if (s.target === "ON_HOLD") E.hold(db, ctx("u-riya"), { id, reason: s.holdReason! });
  if (s.target === "PRODUCTION_RELEASED" && s.downloads) {
    const rel = r().releases[0];
    for (let i = 0; i < s.downloads; i++) E.recordDownload(db, ctx("u-kabir", 1, 6), { id, releaseId: rel.id, artifactId: rel.artifacts[0].id, purpose: i ? "Re-run" : "Plate making" });
  }
  return t - startMs;
}

function rechain(db: DB) {
  db.audit.sort((a, b) => a.at.localeCompare(b.at) || a.seq - b.seq);
  let prev = "GENESIS";
  db.audit.forEach((e, i) => { e.seq = i + 1; e.id = `EV-${e.seq}`; e.prev = prev; e.hash = E.auditHash(prev, e.seq, e.at, e.actor, e.action, e.requestId, e.detail); prev = e.hash; });
  db.mail.sort((a, b) => b.at.localeCompare(a.at));
  db.events.sort((a, b) => b.at.localeCompare(a.at));
}

export function buildSeed(): DB {
  const now = Date.now();
  const db = emptyDB();
  SPECS.forEach((s, i) => {
    const probe = emptyDB(); // measure elapsed time deterministically, then replay so the story ends `tailH` ago
    probe.counters = { ...db.counters };
    const elapsed = build(probe, s, 0, i + 1);
    const start = now - (s.tailH ?? 4) * 3600_000 - elapsed;
    build(db, s, Math.max(start, now - 20 * 86400_000), i + 1);
  });
  // an PrepFlow output that matches nothing, waiting for a human
  const f = mockFile("orphan-prepflow");
  db.events.unshift({ id: "IE-ORPH", externalEventId: "evt-orphan-001", externalJobId: "PF-JOB-1099", erpItemCode: "KST-LBL-1", fileType: "CUSTOMER_PROOF_PDF", filename: "Mango_Fizz_1L_label_R01.pdf", size: f.size, sha256: f.sha256, revisionHint: "R01", at: new Date(now - 2 * 3600_000).toISOString(), status: "QUARANTINED", note: "No open order is waiting on KST-LBL-1. Held for a human to match." });
  // dispatch stage: the two newest releases are still at the press, then one dispatched, the oldest delivered. Each move goes through the engine so it is on the record.
  db.requests.filter((r) => r.status === "PRODUCTION_RELEASED").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).forEach((r, i) => {
    r.fulfil = "IN_PRODUCTION"; const rel = Date.parse(r.releases[0].at); const cap = now - 40 * 60_000;
    const move = (state: "DISPATCHED" | "DELIVERED", t: number) => E.setFulfilment(db, { actor: PATH_USER(db, "u-kabir"), now: new Date(Math.min(t, cap)).toISOString() }, { id: r.id, state });
    if (i >= 2) move("DISPATCHED", rel + 5 * 3600_000);
    if (i >= 3) move("DELIVERED", rel + 31 * 3600_000);
  });
  const stuck = db.requests.filter((r) => r.flag).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]; // the newest approval did not get through: shows the retry path
  if (stuck) { stuck.flag = { status: "FAILED", attempts: 2, lastAttempt: stuck.updatedAt, error: "Lumen Press's server did not answer (timeout). The flag stays queued." }; }
  const waiting = db.requests.find((r) => r.status === "PREPRESS_QUEUED" && !r.versions.length); // the lead has already handed one waiting job to someone
  if (waiting) E.assignPrepress(db, { actor: db.users.find((u) => u.id === "u-meera")!, now: new Date(now - 90 * 60_000).toISOString() }, { id: waiting.id, userId: "u-p3" });
  db.requests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  rechain(db);
  db.counters.id += 100;
  return db;
}
export type { Request };
