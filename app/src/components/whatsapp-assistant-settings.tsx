"use client";

import { useEffect, useState, type FormEvent } from "react";

export function WhatsAppAssistantSettings() {
  const [phone, setPhone] = useState("");
  const [configured, setConfigured] = useState(false);
  const [provider, setProvider] = useState<string | null>(null);
  const [channel, setChannel] = useState<{ status: string; connectUrl?: string; phone?: string } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  useEffect(() => { fetch("/api/settings/whatsapp", { cache: "no-store" }).then(async response => {
    const data = await response.json(); if (!response.ok) throw new Error(data.error); setPhone(data.phone || ""); setConfigured(!!data.configured); setProvider(data.provider || null);
    const coexy = await fetch("/api/settings/whatsapp/coexy", { cache: "no-store" }).then(item => item.json()); if (coexy.channel) setChannel(coexy.channel);
  }).catch(error => setMessage(error instanceof Error ? error.message : "Não foi possível carregar.")).finally(() => setBusy(false)); }, []);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/settings/whatsapp", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error); setPhone(data.phone); setMessage("Número autorizado para conversar com a Luma.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  }
  async function connectCoexy() {
    setBusy(true); setMessage("");
    try { const response = await fetch("/api/settings/whatsapp/coexy", { method: "POST" }); const data = await response.json(); if (!response.ok) throw new Error(data.error); setChannel(data.channel); setMessage("Canal criado. Abra o link para conectar o WhatsApp do consultório."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível criar o canal Coexy."); }
    finally { setBusy(false); }
  }
  return <form className="settings-form" onSubmit={save}>
    <p className="muted">Vincule o número usado pelo profissional. Inclua país e DDD, sem espaços: <strong>5581999999999</strong>.</p>
    <label>WhatsApp autorizado<input type="tel" inputMode="numeric" value={phone} onChange={event => setPhone(event.target.value.replace(/\D/g, ""))} maxLength={15} placeholder="5581999999999" /></label>
    <p className={configured ? "success-message" : "agenda-alert"}>{configured ? provider === "coexy" ? "Coexy configurada no servidor. O canal individual será vinculado na próxima etapa." : "Canal da Meta configurado no servidor." : "O número pode ser salvo agora; ainda faltam as credenciais do WhatsApp no servidor."}</p>
    {provider === "coexy" && <div className="settings-inline-actions"><button type="button" className="secondary" onClick={connectCoexy} disabled={busy}>{channel ? "Atualizar conexão" : "Conectar WhatsApp pela Coexy"}</button>{channel?.connectUrl && <a className="primary" href={channel.connectUrl} target="_blank" rel="noreferrer">Abrir conexão oficial</a>}</div>}
    {channel && <p className="muted">Status do canal: <strong>{channel.status === "active" ? "conectado" : channel.status === "pending" ? "aguardando conexão" : channel.status}</strong>{channel.phone ? ` · ${channel.phone}` : ""}</p>}
    {message && <p role="status">{message}</p>}
    <button className="primary" disabled={busy}>{busy ? "Salvando..." : "Autorizar número"}</button>
  </form>;
}
