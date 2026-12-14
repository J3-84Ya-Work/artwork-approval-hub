"use client";
// Small "add it right here" forms, opened from the "Add a new …" row of a dropdown.
import { useEffect, useState } from "react";
import { addCustomer, addItem } from "@/lib/engine";
import { act } from "@/lib/store";
import { Btn, Field, Input, Modal, report } from "./ui";

export function AddCustomerModal({ open, onClose, name, onCreated }: { open: boolean; onClose: () => void; name: string; onCreated: (customerId: string) => void }) {
  const [f, setF] = useState({ name: "", domain: "", cname: "", cmobile: "", cemail: "" });
  useEffect(() => { if (open) setF({ name, domain: "", cname: "", cmobile: "", cemail: "" }); }, [open, name]); // start from what was typed in the dropdown
  const save = () => {
    const res = act(addCustomer, { name: f.name, domain: f.domain, contact: { name: f.cname, mobile: f.cmobile, email: f.cemail } });
    if (report(res, `${f.name.trim()} added as a customer.`) && res.ok) { onClose(); onCreated(res.value); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add a new customer" sub="They are on the list straight away. You can add more people and set how approvals work from Customer contacts.">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
        <Field label="Company name">{(id) => <Input id={id} autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Zenith Foods" />}</Field>
        <Field label="Email domain" hint="Optional. For example zenithfoods.com.">{(id) => <Input id={id} inputMode="url" autoCapitalize="none" value={f.domain} onChange={(e) => setF({ ...f, domain: e.target.value })} placeholder="zenithfoods.com" />}</Field>
        <div className="grid gap-3 rounded-xl bg-plate p-4">
          <div><p className="text-[13px] font-bold">First person to approve proofs</p><p className="text-[13px] text-mute">Optional. They can sign in with this mobile number straight away. No code is sent.</p></div>
          <Field label="Name">{(id) => <Input id={id} value={f.cname} onChange={(e) => setF({ ...f, cname: e.target.value })} placeholder="Meera Shah" />}</Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Mobile number">{(id) => <Input id={id} inputMode="tel" value={f.cmobile} onChange={(e) => setF({ ...f, cmobile: e.target.value })} placeholder="98765 43210" />}</Field>
            <Field label="Email">{(id) => <Input id={id} type="email" value={f.cemail} onChange={(e) => setF({ ...f, cemail: e.target.value })} />}</Field>
          </div>
        </div>
        <div className="flex justify-end gap-2"><Btn onClick={onClose}>Back</Btn><Btn v="primary" type="submit">Add customer</Btn></div>
      </form>
    </Modal>
  );
}

export function AddItemModal({ open, onClose, customerId, customerName, typed, onCreated }: { open: boolean; onClose: () => void; customerId: string; customerName: string; typed: string; onCreated: (code: string) => void }) {
  const [f, setF] = useState({ code: "", description: "" });
  useEffect(() => { if (open) { const looksLikeCode = !!typed && !/\s/.test(typed); setF({ code: looksLikeCode ? typed.toUpperCase() : "", description: looksLikeCode ? "" : typed }); } }, [open, typed]);
  const save = () => {
    const res = act(addItem, { customerId, code: f.code, description: f.description });
    if (report(res, `${f.code.trim().toUpperCase()} added to ${customerName}'s items.`) && res.ok) { onClose(); onCreated(res.value); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add a new item code" sub={`For ${customerName}. It joins their item list and is selected for this order.`}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
        <Field label="Item code" hint="3 to 24 letters, numbers or dashes. For example KST-CAN-330B.">{(id) => <Input id={id} autoFocus autoCapitalize="characters" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="KST-CAN-330B" />}</Field>
        <Field label="Description">{(id) => <Input id={id} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Berry Blast can sleeve 330ml" />}</Field>
        <div className="flex justify-end gap-2"><Btn onClick={onClose}>Back</Btn><Btn v="primary" type="submit">Add item code</Btn></div>
      </form>
    </Modal>
  );
}
