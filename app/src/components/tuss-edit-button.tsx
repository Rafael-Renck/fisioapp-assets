"use client";

import { FormEvent, useState } from "react";

type Procedure = { id: string; description: string; category: string; cbo: string; unitAmountCents: number; notes: string };

export function TussEditButton({ procedure, onSaved }: { procedure: Procedure; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/faturamento/tuss", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: procedure.id, action: "update", ...Object.fromEntries(new FormData(event.currentTarget)) }) });
    const result = await response.json();
    if (!response.ok) { setMessage(result.error); return; }
    setOpen(false);
    onSaved();
  }
  return <><button className="secondary" onClick={() => setOpen(true)}>Editar</button>{open && <div className="billing-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}><form className="billing-modal" onSubmit={save}><div className="modal-heading"><div><span className="eyebrow">EDITAR PROCEDIMENTO</span><h2>Atualizar cadastro</h2><p>{procedure.description}</p></div><button type="button" className="icon-button" onClick={() => setOpen(false)}>×</button></div>{message && <div className="error-message">{message}</div>}<div className="billing-form-grid"><label>Descrição<input name="description" defaultValue={procedure.description} required /></label><label>Categoria<input name="category" defaultValue={procedure.category} /></label><label>CBO<input name="cbo" defaultValue={procedure.cbo} /></label><label>Valor negociado (R$)<input name="unitAmount" type="number" min="0" step="0.01" defaultValue={(procedure.unitAmountCents / 100).toFixed(2)} /></label><label className="billing-wide">Observações<textarea name="notes" rows={3} defaultValue={procedure.notes} /></label></div><div className="modal-actions"><button type="button" className="secondary" onClick={() => setOpen(false)}>Cancelar</button><button className="primary">Salvar alterações</button></div></form></div>}</>;
}
