"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "./icon";

type Draft = Record<string, string | boolean>;
type AssistantResult = { reply: string; actionType: "none" | "create_patient" | "book_appointment"; ready: boolean; draft: Draft };
type Message = { role: "user" | "assistant"; text: string };

export function AiAssistant() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", text: "Olá, eu sou a Luma. Posso cadastrar pacientes e criar agendamentos. O que você precisa?" }]);
  const [draft, setDraft] = useState<Draft>({});
  const [pending, setPending] = useState<AssistantResult | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const open = () => dialog.current?.showModal(); window.addEventListener("fisioapp:open-luma", open); return () => window.removeEventListener("fisioapp:open-luma", open); }, []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, data = new FormData(form), message = String(data.get("message") || "").trim();
    if (!message || busy) return; form.reset(); setMessages(current => [...current, { role: "user", text: message }]); setBusy(true); setPending(null);
    try {
      const response = await fetch("/api/ai/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, draft }) });
      const result = await response.json() as AssistantResult & { error?: string };
      if (!response.ok) throw new Error(result.error || "Não foi possível responder.");
      setDraft(result.draft || {}); setMessages(current => [...current, { role: "assistant", text: result.reply }]);
      if (result.ready && result.actionType !== "none") setPending(result);
    } catch (error) { setMessages(current => [...current, { role: "assistant", text: error instanceof Error ? error.message : "Não foi possível responder." }]); }
    finally { setBusy(false); }
  }

  async function execute() {
    if (!pending || busy) return; setBusy(true);
    try {
      const d = pending.draft;
      const patientBody = { name: d.name || "", phone: d.phone || "", email: d.email || "", birthDate: d.birthDate || "", insurance: d.insurance || "", notes: "", pregnant: d.pregnant === true, dueDate: d.dueDate || "", babyName: d.babyName || "", careType: "Default", source: "Luma", referringDoctor: "" };
      const bookingBody = { action: "book", patientId: d.patientId, date: d.date, time: d.time, locationId: d.locationId, serviceId: d.serviceId, insurance: d.insurance || "", authorizationCode: d.authorizationCode || "", notes: d.notes || "", count: 1, weekdays: [] };
      const response = await fetch(pending.actionType === "create_patient" ? "/api/patients" : "/api/agenda", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pending.actionType === "create_patient" ? patientBody : bookingBody) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Não foi possível concluir.");
      setMessages(current => [...current, { role: "assistant", text: pending.actionType === "create_patient" ? `Paciente ${result.name} cadastrada com sucesso.` : "Agendamento criado com sucesso." }]);
      setDraft({}); setPending(null);
    } catch (error) { setMessages(current => [...current, { role: "assistant", text: error instanceof Error ? error.message : "Não foi possível concluir." }]); }
    finally { setBusy(false); }
  }

  return <><button type="button" className="ai-assistant-trigger" onClick={() => dialog.current?.showModal()} aria-label="Conversar com a Luma"><span>✦</span> Luma</button><dialog ref={dialog} className="ai-assistant-dialog" onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}><div className="ai-assistant-head"><div><span>✦</span><div><strong>Luma</strong><small>Sua assistente no FisioApp</small></div></div><button className="icon-button" onClick={() => dialog.current?.close()} aria-label="Fechar"><Icon name="close" /></button></div><div className="ai-assistant-messages" aria-live="polite">{messages.map((item, index) => <p className={item.role} key={index}>{item.text}</p>)}{busy && <p className="assistant">A Luma está organizando...</p>}</div>{pending && <div className="ai-assistant-confirm"><strong>Confirmar esta ação?</strong><span>{pending.reply}</span><div><button className="secondary" onClick={() => { setPending(null); setMessages(current => [...current, { role: "assistant", text: "Tudo bem. Diga o que deseja corrigir." }]); }}>Corrigir</button><button className="primary" disabled={busy} onClick={() => void execute()}>Confirmar</button></div></div>}<form className="ai-assistant-form" onSubmit={send}><input name="message" autoComplete="off" placeholder="Ex.: Luma, marque Ana amanhã às 9h" maxLength={2000} /><button className="primary" disabled={busy} aria-label="Enviar">→</button></form><small className="ai-assistant-note">A Luma prepara a ação e você confirma antes de salvar.</small></dialog></>;
}
