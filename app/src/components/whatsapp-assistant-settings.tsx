"use client";

import { useEffect, useState, type FormEvent } from "react";

export function WhatsAppAssistantSettings() {
  const [phone, setPhone] = useState("");
  const [configured, setConfigured] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  useEffect(() => { fetch("/api/settings/whatsapp", { cache: "no-store" }).then(async response => {
    const data = await response.json(); if (!response.ok) throw new Error(data.error); setPhone(data.phone || ""); setConfigured(!!data.configured);
  }).catch(error => setMessage(error instanceof Error ? error.message : "Não foi possível carregar.")).finally(() => setBusy(false)); }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/settings/whatsapp", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error); setPhone(data.phone); setMessage("Número autorizado para conversar com a Luma.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  }
  return <form className="settings-form" onSubmit={save}>
    <p className="muted">Vincule o número usado pelo profissional. Inclua país e DDD, sem espaços: <strong>5581999999999</strong>.</p>
    <label>WhatsApp autorizado<input type="tel" inputMode="numeric" value={phone} onChange={event => setPhone(event.target.value.replace(/\D/g, ""))} maxLength={15} placeholder="5581999999999" /></label>
    <p className={configured ? "success-message" : "agenda-alert"}>{configured ? "Canal da Meta configurado no servidor." : "O número pode ser salvo agora; ainda faltam as credenciais da Meta no servidor."}</p>
    {message && <p role="status">{message}</p>}
    <button className="primary" disabled={busy}>{busy ? "Salvando..." : "Autorizar número"}</button>
  </form>;
}
