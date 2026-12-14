"use client";
// Open lists behind dropdowns (material, printing process, steps after printing…): the built-in choices plus anything people have added.
import { useState } from "react";
import { toast } from "@/components/ui";
import { addListOption } from "./engine";
import { act, useApp } from "./store";
import type { ListKey } from "./types";

export function useList(key: ListKey, builtin: readonly string[]) {
  const app = useApp(); const [mine, setMine] = useState<string[]>([]);
  const shared = app?.db.lists?.[key] ?? []; const staff = !!app && app.user.role !== "CUSTOMER";
  const options = [...builtin, ...shared.filter((x) => !builtin.includes(x)), ...mine.filter((x) => !builtin.includes(x) && !shared.includes(x))];
  /** Adds what was typed and returns the value to select, or null when it was refused (the reason is shown). */
  const add = (text: string): string | null => {
    const v = text.trim().replace(/\s+/g, " ");
    const have = options.find((o) => o.toLowerCase() === v.toLowerCase()); if (have) return have; // already there: just select it
    if (staff) { const r = act(addListOption, { list: key, value: v, builtin: [...builtin] }); if (!r.ok) { toast(r.error, "err"); return null; } toast(`“${r.value}” added. It is in the list from now on.`); return r.value; }
    // a customer's own entry stays on this form: other customers must never see it in their lists
    if (v.length < 2 || v.length > 60) { toast("Use 2 to 60 characters.", "err"); return null; }
    setMine((m) => [...m, v]); return v;
  };
  return { options, add };
}
