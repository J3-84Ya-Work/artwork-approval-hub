import type { Decision, Request, Version } from "./types";
/** Plain-text approval receipt. Not a qualified digital signature, and says so. */
export const receipt = (r: Request, v: Version, d: Decision) =>
  `APPROVAL RECEIPT (mock-up, not a qualified digital signature)\n\nOrder:     ${r.id}\nArtwork:   ${r.title}\nItem code: ${r.itemCode ?? "-"}\nVersion:   v${v.n}\nFile:      ${v.filename}\nSHA-256:   ${v.sha256}\n\nDecision:  ${d.decision}\nBy:        ${d.byName} (${d.role})${d.onBehalfOf ? `\nFor:       ${d.onBehalfOf} (delegation ${d.delegationId})` : ""}\nAt:        ${d.at}\nMethod:    ${d.method}\nTerms:     ${d.termsVersion}\nComment:   ${d.comment || "-"}\n`;
