"use client";
import { useEffect, useState, type FormEvent } from "react";
import type { PublicSlot } from "../lib/professional-availability";

const formatDay = (date: string) => new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(date + "T12:00:00Z"));
const slotLabel = (slot: PublicSlot) => `${formatDay(slot.date)} às ${slot.time}`;
export function PublicAppointmentForm({ slug, services, locations, whatsapp }: { slug: string; services: { id: string; name: string }[]; locations: { id: string; name: string }[]; whatsapp: string }) {
  const origin = `/api/public-professional/${encodeURIComponent(slug)}`;
  const [service, setService] = useState(services.length === 1 ? services[0].id : "");
  const [slots, setSlots] = useState<PublicSlot[]>([]), [day, setDay] = useState(""), [slot, setSlot] = useState<PublicSlot | null>(null);
  const [notice, setNotice] = useState(""), [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [query, refresh] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  useEffect(() => {
    const controller = new AbortController();
    if (!service && services.length) { setSlots([]); setState("ready"); return () => controller.abort(); }
    setState("loading");
    fetch(origin + "?slots=1&serviceId=" + encodeURIComponent(service), { signal: controller.signal, cache: "no-store" })
      .then(async response => { if (!response.ok) throw new Error(); return response.json(); })
      .then((data: {slots: PublicSlot[]}) => { if (controller.signal.aborted) return; setSlots(data.slots); setDay(data.slots[0]?.date || ""); setState("ready"); })
      .catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [origin, service, services.length, query]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget, data = new FormData(form);
    setBusy(true); setNotice("");
    try {
      const response = await fetch(origin, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: data.get("name"), phone: data.get("phone"), email: data.get("email"), serviceId: service, locationId: data.get("locationId"), preferredPeriod: data.get("preferredPeriod"), message: data.get("message"), website: data.get("website"), consent: data.get("consent") === "on", requestedSlot: slot }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      form.reset(); setSent(true);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível enviar.";
      setNotice(message);
      if (message.includes("não está mais disponível")) { setSlot(null); refresh(n => n + 1); }
    } finally { setBusy(false); }
  }
  const dates = [...new Set(slots.map(item => item.date))];
  const heading = sent ? "Solicitação enviada" : "Solicite um atendimento";
  return <>
    <section className="pv-section pv-booking" id="solicitar" aria-labelledby="pv-booking-title">
      <div className="pv-wrap pv-booking-grid">
        <div><p className="pv-kicker">AGENDA ONLINE</p><h2 id="pv-booking-title">{heading}</h2><p>{sent ? "A profissional recebeu sua solicitação e entrará em contato." : "Escolha um horário para solicitar. A profissional confirma o atendimento depois, pelo contato informado."}</p>
        {!sent && <div className="pv-slots">
          {services.length > 0 && <label htmlFor="pv-service">Serviço de interesse <select id="pv-service" value={service} onChange={event => { setService(event.target.value); setSlot(null); setSlots([]); setDay(""); }}><option value="">Quero conversar primeiro</option>{services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
          {state === "loading" ? <p role="status">Consultando os horários…</p> : state === "error" ? <div><p>Não foi possível consultar os horários. Você pode enviar sua preferência.</p><button type="button" className="pv-secondary" onClick={() => refresh(v => v + 1)}>Consultar novamente</button></div> : dates.length > 0 ? <>
            <p className="pv-kicker">PRÓXIMOS HORÁRIOS · HORA DE BRASÍLIA</p>
            <div className="pv-slots-row" role="group" aria-label="Dia do atendimento">{dates.map(date => <button type="button" key={date} aria-pressed={day === date} onClick={() => { setDay(date); setSlot(null); }}>{formatDay(date)}</button>)}</div>
            <div className="pv-slots-row" role="group" aria-label="Horário para solicitar">{slots.filter(item => item.date === day).map(item => <button type="button" key={item.time} aria-pressed={slot?.date === item.date && slot.time === item.time} onClick={() => setSlot(item)}>{item.time}</button>)}</div>
            <p role="status">{slot ? `Preferência: ${slotLabel(slot)}.` : "Nenhum horário selecionado."}</p>
            {slot && <button type="button" className="pv-clear-slot" onClick={() => setSlot(null)}>Retirar preferência de horário</button>}
          </> : <p>{!service && services.length ? "Selecione um serviço para consultar os horários." : "Nenhum horário para solicitar nos próximos dias."} Você também pode pedir atendimento pelo formulário.</p>}
        </div>}
        </div>
        {sent ? <div className="pv-form" role="status"><p>O envio não confirma o agendamento.</p><button type="button" className="pv-primary" onClick={() => { setSent(false); setSlot(null); refresh(v => v + 1); }}>Enviar outra solicitação</button></div> :
          <form className="pv-form" id="confirmar-atendimento" onSubmit={submit}>
            <h3>{slot ? slotLabel(slot) : "Seus dados para contato"}</h3>
            <label>Seu nome<input autoComplete="name" name="name" required minLength={2} maxLength={120} /></label>
            <label>WhatsApp<input autoComplete="tel" name="phone" required type="tel" maxLength={30} /></label>
            <details><summary>Mais opções (opcional)</summary><div className="pv-extra-fields"><label>E-mail<input name="email" type="email" autoComplete="email" maxLength={254} /></label>
            {locations.length > 0 && <label>Local preferido<select name="locationId"><option value="">Sem preferência</option>{locations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
            {!slot && <label>Melhor período<select name="preferredPeriod"><option value="">Qualquer período</option><option>Manhã</option><option>Tarde</option><option>Noite</option></select></label>}
            <label>Como podemos ajudar?<textarea name="message" rows={4} maxLength={600} /></label></div></details>
            <label className="pv-honeypot" aria-hidden="true">Site<input name="website" tabIndex={-1} autoComplete="off" /></label>
            <label className="pv-consent"><input name="consent" type="checkbox" required /> Autorizo o uso destes dados somente para contato sobre o atendimento.</label>
            {notice && <p role="alert">{notice}</p>}<button className="pv-primary" disabled={busy}>{busy ? "Enviando…" : "Solicitar atendimento"}</button>
          </form>}
      </div>
    </section>
    {!sent && <nav className="pv-dock" aria-label="Agendamento e contato">
      <a className="pv-primary" href={slot ? "#confirmar-atendimento" : "#solicitar"}>{slot ? `Agendar · ${slotLabel(slot)}` : "Agendar"}</a>
      {whatsapp && <a className="pv-secondary" href={whatsapp} target="_blank" rel="noreferrer">WhatsApp</a>}
    </nav>}
  </>;
}
