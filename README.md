# Artwork Approval Hub

**Live demo:** [artwork-approval-hub.vercel.app](https://artwork-approval-hub.vercel.app)

Approval, versioning and production-release control for packaging artwork. It answers one question a printer gets asked when a pack comes out wrong: *was this exact file approved, by whom, and is it what went to press?*

> Showcase build. Every customer, person and file is invented. It runs entirely in the browser with demo data in `localStorage`. The prepress engine and the ERP are simulated adapters. Use the persona switcher (bottom-left) to see each role, and "Reset demo data" to start over.

## The problem

Packaging artwork goes through many proof rounds between a customer, sales, prepress and QA. Approvals arrive over email and chat, versions get overwritten, and the file printed is not always the file approved. When a printed pack has a mistake, nobody can prove what was signed off.

## What it does

- **Immutable versions.** A new proof supersedes the old one, and superseded versions cannot be approved.
- **Approval bound to a fingerprint.** Each decision is tied to one version and its **SHA-256 hash**. Uploads are hashed in the browser, so identical bytes are detected. The item code locks after approval.
- **Tamper-evident audit trail.** Every event is **hash-chained** and the chain is verified on load. The admin "Tamper" button edits a past entry so you can watch detection fire.
- **Separation of duties.** QA cannot be done by the proof's author. Customers see only their own company. Release to production is a separate gate, and the press file must link by hash to the approved proof.
- **Approval chains.** 1–3 approvers per customer, run in parallel or in sequence with hand-over timers, plus delegation, reviewers and working-hours SLA escalation.
- **Integration adapter behaviour.** Prepress output events are idempotent, half-written files wait, and unmatched outputs are quarantined until a person matches them. The approval hand-off to the ERP queues and retries; flip "server down" to see it.
- **Role dashboards.** Every role (customer, sales, prepress, QA, release, production, owner, admin) gets its own "do this next" view, with KPIs computed from the event log.
- **Swimlane walkthrough** at `/workflow`: an order from brief to press, with "Open it" buttons that sign in as the right person.

## How it is built

| Layer | Detail |
|---|---|
| Workflow engine | `lib/engine.ts`: every rule is enforced in code, and refused actions are written to the audit trail |
| Permissions | `lib/perm.ts`: one `can(user, action)` gate, role → verb matrix |
| Store | `lib/store.ts`: event log persisted to `localStorage`, all views derived from it |
| UI | Next.js App Router, React 19, Tailwind CSS v4, lucide icons |

## Run locally

```bash
npm install
npm run dev     # http://localhost:3000
```

## What is simulated

Prepress engine and ERP connections, e-mail (an outbox list), proof previews (a generated carton render) and press-file downloads (a verification stub). Roles are checked in the browser only. A production build moves the engine behind an API.

---

Built by [Jatin Chourasiya](https://jatinchourasiya.com).
