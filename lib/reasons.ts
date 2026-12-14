// Why a customer sends a proof back. Pick at least one, then say more in words.
export const REASONS = ["Text or typo", "Colour", "Image quality", "Missing content", "Layout", "Other"] as const;
export const countReasons = (decisions: { decision: string; reasons?: string[] }[]) => {
  const n: Record<string, number> = {}; for (const d of decisions) if (d.decision !== "APPROVED") for (const r of d.reasons ?? []) n[r] = (n[r] ?? 0) + 1; return n;
};
