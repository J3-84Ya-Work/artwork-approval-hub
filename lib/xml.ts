// Job XML in, orders out. Browser-only (uses DOMParser). Accepts one <ArtworkJob> or many inside <ArtworkJobs>.
import { PROCESSES } from "./processes";

export interface XmlJob { customerId?: string; customer: string; title: string; product: string; itemCode?: string; due: string; urgent: boolean; processes: string[]; problems: string[] }
export const SAMPLE_XML = `<ArtworkJobs>
  <ArtworkJob>
    <Customer>Kestrel Beverages</Customer>
    <ItemCode>KST-LBL-9</ItemCode>
    <Title>Mango Fizz 1L label</Title>
    <Product>Mango Fizz</Product>
    <DueDate>{{DUE}}</DueDate>
    <Processes><Process>Offset printing</Process><Process>Hot foil</Process><Process>Die cutting</Process></Processes>
  </ArtworkJob>
  <ArtworkJob>
    <Customer>Greenleaf Organics</Customer>
    <Title>Oat Crunch 500g carton</Title>
    <Product>Oat Crunch</Product>
    <Urgent>true</Urgent>
    <Processes><Process>Offset printing</Process><Process>Aqueous varnish</Process><Process>Gluing</Process></Processes>
  </ArtworkJob>
</ArtworkJobs>`;

export function parseJobs(xml: string, customers: { id: string; name: string }[], today: Date, knownSteps: readonly string[] = PROCESSES): { jobs: XmlJob[]; error?: string } {
  const doc = new DOMParser().parseFromString(xml.trim(), "application/xml");
  if (doc.querySelector("parsererror")) return { jobs: [], error: "This is not valid XML. Check that every tag is closed." };
  const nodes = doc.documentElement.tagName === "ArtworkJob" ? [doc.documentElement] : Array.from(doc.documentElement.querySelectorAll("ArtworkJob"));
  if (!nodes.length) return { jobs: [], error: "No <ArtworkJob> found. Each job sits inside an <ArtworkJob> tag." };
  const get = (n: Element, t: string) => n.querySelector(`:scope > ${t}`)?.textContent?.trim() ?? "";
  return {
    jobs: nodes.map((n) => {
      const problems: string[] = []; const customer = get(n, "Customer"); const c = customers.find((x) => x.name.toLowerCase() === customer.toLowerCase());
      if (!c) problems.push(customer ? `We do not have a customer called “${customer}”.` : "Customer is missing.");
      const title = get(n, "Title"); if (title.length < 3) problems.push("Title is missing.");
      let due = get(n, "DueDate"); if (!due) { const d = new Date(today.getTime() + 7 * 864e5); due = d.toISOString().slice(0, 10); } else if (!/^\d{4}-\d{2}-\d{2}$/.test(due) || isNaN(+new Date(due))) problems.push(`Due date “${due}” should look like 2026-11-20.`);
      const procs = Array.from(n.querySelectorAll("Processes > Process")).map((p) => p.textContent?.trim() ?? "").filter(Boolean);
      const unknown = procs.filter((p) => !knownSteps.includes(p)); if (unknown.length) problems.push(`Unknown step: ${unknown.join(", ")}.`);
      return { customerId: c?.id, customer, title, product: get(n, "Product") || title, itemCode: get(n, "ItemCode") || undefined, due, urgent: get(n, "Urgent").toLowerCase() === "true", processes: procs.filter((p) => knownSteps.includes(p)), problems };
    }),
  };
}
