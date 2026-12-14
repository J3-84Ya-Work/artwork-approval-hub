import type { DB } from "./types";

/** stage = which of the six stages of the journey this step belongs to (see journey.ts); the side menu uses the same numbers */
export interface Step { n: number; stage: number; lane: number; role: string; title: string; short: string; does: string[]; hub: string[]; persona: string; open: string; path: (db: DB) => string }
/** feature, the step it belongs to (0 = the whole flow), where to see it, and a line on what it gives you */
export type Feature = [string, number, string, string];
export interface Flow { lanes: string[]; steps: Step[]; loop: { from: number; to: number; label: string }; status: [string, "cyan" | "yellow" | "magenta" | "green" | "violet" | "ink"][][]; rules: [string, string][]; options: [string, string][]; fits: [string, string][]; features: Feature[]; featuresTitle: string }

const by = (db: DB, t: string) => db.requests.find((r) => r.title.startsWith(t))?.id ?? "";
const proof = (db: DB, t: string) => { const r = db.requests.find((x) => x.title.startsWith(t)); const v = r && [...r.versions].reverse().find((x) => !x.supersededBy); return r && v ? `/orders/${r.id}/proof/${v.id}` : "/orders"; };

/** Full flow: what the manufacturer's team and the pitch audience see. Nine steps across six stages, order to dispatch. */
export const FACTORY: Flow = {
  lanes: ["Customer", "Sales", "Prepress and QA", "Production"],
  steps: [
    { n: 1, stage: 1, lane: 0, role: "Customer", title: "Place the order", short: "Upload files and say what you need.", persona: "u-aarav", open: "New order", path: () => "/orders/new",
      does: ["Sign in with the registered mobile number", "Enter product, size, material, colours, due date and the steps after printing (foil, varnish and so on)", "Attach source files. Each one is fingerprinted (SHA-256)"],
      hub: ["Rejects wrong file types, empty files and duplicates", "Tells the sales owner straight away", "Orders can also arrive as an email, as XML from Lumen Press's automation, or logged by prepress with just a customer and a name"] },
    { n: 2, stage: 1, lane: 1, role: "Sales", title: "Confirm the item code", short: "Match the order to the right item.", persona: "u-riya", open: "Order waiting for an item", path: (db) => `/orders/${by(db, "Festive gift box")}`,
      does: ["Choose the item from that customer's item list", "Check look-alike items before choosing", "Ask the customer a question if details are missing", "Orders that arrive as XML already carry their item code"],
      hub: ["Blocks an item that belongs to another customer", "Locks the item code once a proof is approved", "Kept independent of ERP"] },
    { n: 3, stage: 2, lane: 2, role: "Prepress", title: "Pick up and prepare", short: "Start from the board. Time is logged.", persona: "u-dev", open: "Prepress board", path: () => "/prepress",
      does: ["Open the prepress board and press Start working, or take a job the lead handed you", "Prepare the proof in PrepFlow", "Register it, or drop it in the For Approval folder with the order number in the file name", "Say what changed in this version"],
      hub: ["Logs the hours on each round, so rework has a visible cost", "Matches a dropped file to its order by order number or item code", "Waits until PrepFlow has finished writing the file and ignores repeat events", "Locks the exact bytes as an immutable version"] },
    { n: 4, stage: 2, lane: 2, role: "QA lead", title: "Check the proof", short: "Checked by someone other than the maker.", persona: "u-meera", open: "Proof waiting for QA", path: (db) => proof(db, "Cola Zero"),
      does: ["Check size, bleed, barcode, colours, fonts and critical text", "Pass it to the customer, or fail it back with a reason", "Hand waiting jobs to the right operator from the board"],
      hub: ["Refuses QA by the person who made the proof", "Creates the customer's review link, valid 14 days", "Sends it by email, and on WhatsApp too when that customer wants it"] },
    { n: 5, stage: 3, lane: 0, role: "Customer", title: "Decide on that version", short: "Approve, ask for changes or reject.", persona: "u-aarav", open: "Proof to approve", path: (db) => proof(db, "Crunch Granola 400g"),
      does: ["Open the link, zoom, pin a comment or draw a box on the exact spot", "Turn a 3D preview of the pack", "Approve this exact proof, or tick what is wrong (text, colour, image, missing content, layout) and say more", "Several approvers? Each signs in turn (Legal, then Marketing, then Purchase), or all at once"],
      hub: ["Ties the decision to the version and its SHA-256", "Lets only the person whose turn it is decide, and refuses the rest", "Tells the other approvers why, when someone rejects", "Reminds a silent approver, then forwards the proof to the next person", "Gives sales a Follow-ups page to remind by email or WhatsApp", "Hands the order back to prepress on changes or rejection"] },
    { n: 6, stage: 4, lane: 1, role: "Sales", title: "Raise the sales order", short: "Approval is sent to Lumen Press's system.", persona: "u-riya", open: "Approved list", path: () => "/handoff",
      does: ["See the order on the Approved list the moment the last approver signs", "Raise the sales order once Lumen Press's system has the approval", "Planning sees what is ready to start, and what is still waiting"],
      hub: ["Sends one approval flag with the approved file's fingerprint, the approvers and the process list", "Queues it and retries if Lumen Press's server is unreachable. Nothing is lost", "Emails every approver the approved PDF as an attachment", "Locks the file and the process list. The cloud copy is kept one month"] },
    { n: 7, stage: 4, lane: 2, role: "Prepress", title: "Make the press file", short: "Made after approval, linked by hash.", persona: "u-dev", open: "Approved order", path: (db) => `/orders/${by(db, "Calm Blend tea 30-bag")}`,
      does: ["Tick off final artwork, imposition and 1-bit plate file, and the Epson proof", "Create the press-ready file in PrepFlow (PDF/X, step and repeat, separations)", "Register it with the workflow name and tick the technical checks"],
      hub: ["Links the press file to the approved proof by hash", "It is a different file from the proof by design, so hashes are not compared", "Refuses it if that proof is no longer the approved one"] },
    { n: 8, stage: 5, lane: 3, role: "Release", title: "Verify and release", short: "A separate gate checks provenance.", persona: "u-sanjay", open: "Production release", path: () => "/release",
      does: ["Check the approval is current, the press file is linked and the checks passed", "Release for a named job or press, or withdraw if something is wrong"],
      hub: ["Blocks release without verified provenance", "Writes a manifest with a hash anyone can verify", "Stops downloads at once if the release is withdrawn"] },
    { n: 9, stage: 6, lane: 3, role: "Production", title: "Print and dispatch", short: "Print from the release. Mark dispatch.", persona: "u-kabir", open: "Dispatch", path: () => "/dispatch",
      does: ["Download the released press file and give the purpose: plates, press run, reprint or quality check", "Mark the order in production, then dispatched, then delivered, on the Dispatch page"],
      hub: ["Logs who, which file, its hash and when", "Refuses anything from a withdrawn release", "Shows the customer each status change, moving forward only", "Everything stays in the hash-chained audit trail"] },
  ],
  loop: { from: 5, to: 3, label: "Changes requested or rejected: v2 replaces v1 and the old link stops working" },
  status: [
    [["Registered v1", "cyan"], ["In QA", "violet"], ["Sent to customer", "yellow"]],
    [["Approved", "green"], ["or", "ink"], ["Changes requested", "magenta"], ["Registered v2", "cyan"]],
    [["Delivered to Lumen Press", "green"], ["Press file", "cyan"], ["Released", "violet"], ["In production", "cyan"], ["Dispatched", "yellow"], ["Delivered", "green"]],
  ],
  rules: [
    ["Approve one exact version.", "A decision is tied to a version and its SHA-256. A newer version replaces the old one and the old link stops working."],
    ["No silent edits.", "Files are never replaced in place. Not by prepress, not by admins. A change is always a new version."],
    ["Changes need a reason.", "Reject and request-changes both need at least one reason and a written explanation of 10 characters or more."],
    ["QA is independent.", "The person who made a proof cannot pass it."],
    ["Approval is not release.", "The customer approves the proof. The release authority releases the press file, linked to it by hash."],
    ["Nothing starts on a missed approval.", "Work starts, and a sales order is raised, only once Lumen Press's system has acknowledged the approval."],
    ["Everything is on the record.", "Each action is chained to the one before it. A quiet edit breaks the chain and is shown."],
  ],
  options: [
    ["Any approvers, or a named chain", "Set per customer: any one to three people, or named steps such as Legal, Marketing and Purchase, in order or all at once."],
    ["Approvers and reviewers", "Reviewers can pin comments but cannot decide."],
    ["Delegation", "An approver can cover with a colleague for up to 31 days. Decisions are recorded as made on their behalf."],
    ["Reminders and hand-over", "A silent approver is reminded, then the proof is forwarded to the next person and the account manager."],
    ["Email, WhatsApp, group", "Email always. WhatsApp one-to-one is optional. A group post needs a bridge laptop and is still to be agreed."],
    ["Mobile number sign-in", "Registered numbers only, no code. Each decision records the number's last four digits."],
  ],
  fits: [
    ["PrepFlow", "Output arrives by a supported interface: API, drop folder with a manifest, or scripting. Doubtful matches wait for a person."],
    ["Lumen Press's folders", "Jobs arrive as XML. Finished proofs go in For Approval. Approved work comes out in Approved."],
    ["Lumen Press's system", "When the last approver signs, one approval flag goes back and their system updates ERP. We never read or write ERP ourselves."],
    ["Storage", "Previews and working files expire early. The cloud copy of approved work is kept one month, and each approver holds the emailed PDF."],
  ],
  featuresTitle: "Where each part fits",
  features: [
    ["Steps after printing", 1, "/orders/new", "Foil, varnish and so on travel with the approval."],
    ["XML jobs and email intake", 1, "/folders", "Orders appear without typing."],
    ["Prepress board and clock", 3, "/prepress", "Queue, assign, who is on what, hours per round."],
    ["For Approval and Approved folders", 3, "/folders", "Drop a file, it becomes the next version."],
    ["Hours and rework cost", 3, "/prepress", "What each artwork and each reason cost."],
    ["Review link on WhatsApp", 4, "/contacts", "Per customer: email, WhatsApp, group."],
    ["Approval chain", 5, "/contacts", "Named steps, in order or all at once."],
    ["Reasons, box markup, 3D", 5, "/orders", "Say what is wrong and where."],
    ["Reminders and follow-ups", 5, "/follow-ups", "Remind by email or a real WhatsApp chat."],
    ["Approval sent to Lumen Press", 6, "/handoff", "Delivered, queued with retry, ready to start."],
    ["Approved PDF by email", 6, "/integrations", "Every approver holds the exact file."],
    ["Steps after approval", 7, "/orders", "Final artwork, plate file, Epson proof."],
    ["Dispatch status", 9, "/dispatch", "In production, dispatched, delivered."],
    ["Security and trust", 0, "/trust", "Why an approved file cannot change quietly."],
  ],
};

/** What a customer sees: two lanes, plain words, no internal stages. Six steps, one per stage. */
export const CUSTOMER: Flow = {
  lanes: ["You", "The factory"],
  steps: [
    { n: 1, stage: 1, lane: 0, role: "You", title: "Send your order", short: "Upload your files and tell us what you need.", persona: "u-aarav", open: "New order", path: () => "/orders/new",
      does: ["Enter the product, size, material and date you need it", "Name any steps after printing, such as foil or varnish", "Attach your files"], hub: ["Checks the files and tells your account manager", "Gives you an order number you can follow any time"] },
    { n: 2, stage: 2, lane: 1, role: "The factory", title: "We prepare your proof", short: "We match it to your item and prepare a proof.", persona: "u-aarav", open: "Your orders", path: () => "/orders",
      does: ["Your account manager confirms the item", "Our team prepares and checks the proof"], hub: ["Shows you who has the next move, and since when", "Sends you one message when the proof is ready, by email and WhatsApp if you like"] },
    { n: 3, stage: 3, lane: 0, role: "You", title: "Review and decide", short: "Approve, ask for changes or reject.", persona: "u-aarav", open: "Proof to approve", path: (db) => proof(db, "Crunch Granola 400g"),
      does: ["Open the link, zoom in, pin a comment or draw a box on the exact spot", "Turn a 3D preview of the pack", "Compare with the previous version", "Approve, or tick what is wrong and say more"],
      hub: ["Ties your decision to this exact version", "If your company needs several people, each is asked in turn and you can see where it stands", "Records who decided and when", "Never lets a replaced version be approved"] },
    { n: 4, stage: 4, lane: 1, role: "The factory", title: "We lock your approval", short: "You get the approved file by email.", persona: "u-aarav", open: "Your orders", path: () => "/orders",
      does: ["The moment the last person approves, we email everyone the approved PDF", "We tell Lumen Press's team so work and the sales order can start", "We make the press file from your approved proof"], hub: ["Locks the approved file: nobody can edit it, not even us", "Keeps the approved proof and the press file linked"] },
    { n: 5, stage: 5, lane: 1, role: "The factory", title: "We check it before it prints", short: "A separate check before the press.", persona: "u-aarav", open: "Your orders", path: () => "/orders",
      does: ["A different person checks that the press file matches what you approved", "Only then is it released to the press"], hub: ["Does not release anything that is not linked to your approval", "Logs every download of the released file"] },
    { n: 6, stage: 6, lane: 1, role: "The factory", title: "We print and deliver", short: "Follow it: in production, dispatched, delivered.", persona: "u-aarav", open: "Delivery", path: () => "/dispatch",
      does: ["The press only uses the released file", "You see the order move: in production, dispatched, delivered"], hub: ["Tells you each time the order moves on", "Keeps the full history for you to download"] },
  ],
  loop: { from: 3, to: 2, label: "If you ask for changes, we send a new version" },
  status: [[["With the factory", "cyan"], ["Waiting for your decision", "yellow"]], [["Approved", "green"], ["or", "ink"], ["Revision in progress", "cyan"]], [["In production", "cyan"], ["Dispatched", "yellow"], ["Delivered", "green"]]],
  rules: [
    ["You approve one exact version.", "If we change anything, you are asked again."],
    ["Changes need a reason.", "Tick what is wrong and tell us what to change. We fix exactly that."],
    ["You always know who has the next move.", "Every order shows whether it is with you or with us."],
    ["Your approved file stays yours.", "You get it by email the moment you approve. It cannot be edited afterwards."],
    ["Everything is on the record.", "Your decisions, comments and approvals are kept with the order."],
  ],
  options: [
    ["Your mobile number", "You sign in with the number registered with us. No password."],
    ["More than one approver", "Some companies need Legal, Marketing and Purchase to sign, in order or together. Each approval is shown."],
    ["Covering when you are away", "An approver can hand over to a colleague for up to 31 days."],
  ],
  fits: [["Your files", "Each file you send is fingerprinted so we can always show exactly what you sent."], ["Your history", "Every version, decision, reason and comment stays on the order."]],
  featuresTitle: "What you can do",
  features: [
    ["Name the steps after printing", 1, "/orders/new", "Foil, varnish and so on."],
    ["Pin, draw a box, turn a 3D pack", 3, "/orders", "Point at exactly what is wrong."],
    ["Say why", 3, "/orders", "Text, colour, image, missing content, layout."],
    ["Approve with your team", 3, "/contacts", "Each person signs in their turn."],
    ["Approved copy by email", 4, "/orders", "The exact file, with its fingerprint."],
    ["Follow production and delivery", 6, "/dispatch", "In production, dispatched, delivered."],
  ],
};
