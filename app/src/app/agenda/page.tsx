"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { usePatients } from "../../components/patients-provider";
import { PatientFields, patientFromForm } from "../../components/patient-fields";
import type { Block, Config, Location, Service, Session, Status } from "../../lib/store";

const weekdayNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const statuses: Status[] = ["Agendado", "Confirmado", "Realizado", "Cancelado pelo Paciente", "Cancelado pela Fisio", "Não Compareceu"];
const statusStyles: Record<Status, string> = {
  Agendado: "status-agendado",
  Confirmado: "status-confirmado",
  Realizado: "status-realizado",
  "Cancelado pelo Paciente": "status-cancelado-paciente",
  "Cancelado pela Fisio": "status-cancelado-fisio",
  "Não Compareceu": "status-faltou",
};
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const addDays = (date: string, n: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const minute = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const clock = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
const labelDate = (date: string) => new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
const isInsurance = (session: Session) => !!session.insurance && session.insurance.trim().toLocaleLowerCase("pt-BR") !== "particular";
function paymentLabel(session: Session) {
  if (!isInsurance(session) || session.status.startsWith("Cancelado") || session.status === "Não Compareceu") return "";
  if (!session.authorizationCode?.trim()) return "Guia pendente";
  if (session.status !== "Realizado") return "";
  return session.paymentReview?.status || "Pagamento a conferir";
}
const modalityLabel = (session: Session) => session.modality === "home" ? "Domiciliar" : session.modality === "online" ? "Online" : "Consultório";
const suggestedTravelFee = (distanceMeters: number) => Math.max(10, Math.ceil(((distanceMeters / 1000) * 2) / 5) * 5);
function gestationalAge(dueDate: string | undefined, appointmentDate: string) {
  if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return null;
  const due = Date.parse(`${dueDate}T12:00:00Z`);
  const appointment = Date.parse(`${appointmentDate}T12:00:00Z`);
  if (!Number.isFinite(due) || !Number.isFinite(appointment)) return null;
  const days = 280 - Math.round((due - appointment) / 86_400_000);
  if (days < 0) return null;
  return `${Math.floor(days / 7)} semanas e ${days % 7} ${days % 7 === 1 ? "dia" : "dias"}`;
}

type Data = { sessions: Session[]; blocks: Block[]; config: Config; locations: Location[]; services: Service[]; insurances: string[] };
type AgendaInsight = { summary: string; priorities: Array<{ sessionId: string; title: string; reason: string; action: string; severity: "alta" | "media" | "baixa" }> };
type RouteEstimate = { distanceMeters: number; durationSeconds: number; destinationLabel: string };

export default function AgendaPage() {
  const { patients, addPatient } = usePatients();
  const [date, setDate] = useState(today);
  const [data, setData] = useState<Data | null>(null);
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"agenda" | "bloqueios" | "config">("agenda");
  const [canConfigure, setCanConfigure] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [patientView, setPatientView] = useState(false);
  const [patientId, setPatientId] = useState("");
  const [bookingInsurance, setBookingInsurance] = useState("");
  const [homeCareEnabled, setHomeCareEnabled] = useState(false);
  const [modality, setModality] = useState<"clinic" | "home" | "online">("clinic");
  const [visitAddress, setVisitAddress] = useState("");
  const [routeEstimate, setRouteEstimate] = useState<RouteEstimate | null>(null);
  const [routeBusy, setRouteBusy] = useState(false);
  const [routeError, setRouteError] = useState("");
  const [travelFee, setTravelFee] = useState("");
  const [patientFieldsVersion, setPatientFieldsVersion] = useState(0);
  const [modalNotice, setModalNotice] = useState("");
  const [bookingBusy, setBookingBusy] = useState(false);
  const bookingDialog = useRef<HTMLDialogElement>(null);
  const bookingTrigger = useRef<HTMLButtonElement>(null);
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [selected, setSelected] = useState<Session | null>(null);
  const [authorizationCode, setAuthorizationCode] = useState("");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTime, setEditTime] = useState("");
  const [agendaAiBusy, setAgendaAiBusy] = useState(false);
  const [agendaAiResult, setAgendaAiResult] = useState<AgendaInsight | null>(null);
  const [agendaAiError, setAgendaAiError] = useState("");
  const load = useCallback(async () => { const response = await fetch("/api/agenda", { cache: "no-store" }); if (!response.ok) throw new Error("Não foi possível carregar a agenda."); const result = await response.json() as Data; setData(result); return result; }, []);
  useEffect(() => { load().then(result => { const params = new URLSearchParams(location.search); const targetDate = params.get("data"); if (targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate)) setDate(targetDate); const target = result.sessions.find(session => session.id === params.get("atendimento")); if (target) { setDate(target.date); setSelected(target); setAuthorizationCode(target.authorizationCode || ""); setEditDate(target.date); setEditTime(target.time); } }).catch(() => setNotice("Não foi possível carregar a agenda.")); }, [load]);
  useEffect(() => { fetch("/api/auth/me").then(response => response.ok ? response.json() : null).then(user => { setCanConfigure(user?.role === "owner" || user?.role === "physio" || user?.role === "admin"); setHomeCareEnabled(Array.isArray(user?.spaceModules) && user.spaceModules.includes("home_care")); }).catch(() => undefined); }, []);
  useEffect(() => { if (new URLSearchParams(location.search).get("novo") === "1") { setWeekdays([dayOf(date)]); setShowForm(true); } }, []);
  useEffect(() => { setAgendaAiResult(null); setAgendaAiError(""); }, [date]);
  useEffect(() => { const dialog = bookingDialog.current; if (!dialog) return; if (showForm && !dialog.open) dialog.showModal(); else if (!showForm && dialog.open) dialog.close(); }, [showForm]);
  function clearRouteEstimate() { setRouteEstimate(null); setRouteError(""); }
  function closeBooking() { setShowForm(false); setPatientView(false); setPatientId(""); setBookingInsurance(""); setModality("clinic"); setVisitAddress(""); setTravelFee(""); clearRouteEstimate(); setModalNotice(""); bookingTrigger.current?.focus(); }
  function openBooking() { setWeekdays([dayOf(date)]); setShowForm(true); setPatientView(false); setModality("clinic"); setVisitAddress(""); setTravelFee(""); clearRouteEstimate(); setModalNotice(""); setTab("agenda"); load().catch(() => setModalNotice("Não foi possível atualizar as opções de agendamento.")); }
  async function calculateRoute() {
    if (!visitAddress.trim()) { setRouteError("Informe o endereço da visita."); return; }
    if (!navigator.geolocation) { setRouteError("Este dispositivo não permite acessar a localização atual."); return; }
    setRouteBusy(true); setRouteError(""); setRouteEstimate(null);
    navigator.geolocation.getCurrentPosition(async position => {
      try {
        const response = await fetch("/api/routes/distance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ latitude: position.coords.latitude, longitude: position.coords.longitude, address: visitAddress.trim() }) });
        const result = await response.json() as RouteEstimate & { error?: string };
        if (!response.ok) throw new Error(result.error || "Não foi possível calcular a distância.");
        setRouteEstimate(result);
      } catch (error) { setRouteError(error instanceof Error ? error.message : "Não foi possível calcular a distância."); }
      finally { setRouteBusy(false); }
    }, error => {
      setRouteBusy(false);
      setRouteError(error.code === error.PERMISSION_DENIED ? "Permita o acesso à sua localização para calcular a rota." : "Não foi possível obter sua localização atual.");
    }, { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 });
  }
  async function registerPatient(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget; const fields = new FormData(form);
    try {
      const patient = await addPatient(patientFromForm(fields));
      setPatientId(patient.id); setBookingInsurance(patient.insurance && data?.insurances.includes(patient.insurance) ? patient.insurance : ""); setPatientView(false); setModalNotice(`${patient.name} cadastrado. Continue o agendamento.`); form.reset(); setPatientFieldsVersion(version => version + 1);
    } catch (error) { setModalNotice(error instanceof Error ? error.message : "Não foi possível cadastrar o paciente."); }
  }
  async function send(body: Record<string, unknown>, success: string, onError: (message: string) => void = setNotice) {
    try {
      const response = await fetch("/api/agenda", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível salvar.");
      await load(); setNotice(success); return true;
    } catch (error) { onError(error instanceof Error ? error.message : "Erro inesperado."); return false; }
  }
  async function confirmSession(session: Session) {
    if (confirmingId) return;
    setConfirmingId(session.id);
    try { await send({ action: "status", id: session.id, status: "Confirmado" }, "Atendimento confirmado."); }
    finally { setConfirmingId(null); }
  }
  async function analyzeAgenda() {
    setAgendaAiBusy(true); setAgendaAiError(""); setAgendaAiResult(null);
    try {
      const response = await fetch("/api/ai/agenda", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date }) });
      const result = await response.json() as AgendaInsight & { error?: string };
      if (!response.ok) throw new Error(result.error || "Não foi possível analisar a agenda.");
      setAgendaAiResult({ summary: result.summary, priorities: result.priorities || [] });
    } catch (error) { setAgendaAiError(error instanceof Error ? error.message : "Não foi possível analisar a agenda."); }
    finally { setAgendaAiBusy(false); }
  }
  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const fields = new FormData(form);
    const count = Number(fields.get("count")), initialDate = String(fields.get("date") || "");
    const recurrenceDays = count > 1 ? (weekdays.length ? weekdays : [dayOf(initialDate)]) : [];
    const missing = !fields.get("patientId") ? "Selecione o paciente." : !initialDate ? "Informe a data inicial." : !fields.get("time") ? "Informe o horário." : modality === "clinic" && data?.locations.some(item => item.active) && !fields.get("locationId") ? "Selecione o local de atendimento." : modality === "home" && !String(fields.get("visitAddress") || "").trim() ? "Informe o endereço da visita." : data?.services.some(item => item.active) && !fields.get("serviceId") ? "Selecione o tipo de atendimento." : data?.insurances.length && !fields.get("insurance") ? "Selecione o convênio." : !Number.isInteger(count) || count < 1 || count > 260 ? "Informe uma quantidade entre 1 e 260 sessões." : count > 1 && !recurrenceDays.length ? "Selecione pelo menos um dia para a recorrência." : count > 1 && !recurrenceDays.includes(dayOf(initialDate)) ? "A data inicial precisa corresponder a um dos dias marcados na recorrência." : "";
    if (missing) { setModalNotice(missing); return; }
    setBookingBusy(true); setModalNotice("");
    try {
      const ok = await send({ action: "book", patientId: fields.get("patientId"), locationId: fields.get("locationId"), serviceId: fields.get("serviceId"), insurance: fields.get("insurance"), authorizationCode: fields.get("authorizationCode"), modality, visitAddress: fields.get("visitAddress"), travelFee: fields.get("travelFee"), date: initialDate, time: fields.get("time"), notes: fields.get("notes"), count, weekdays: recurrenceDays }, count > 1 ? `${count} sessões recorrentes foram criadas e salvas.` : "Agendamento criado.", setModalNotice);
      if (ok) { closeBooking(); form.reset(); setWeekdays([]); setPatientId(""); setBookingInsurance(""); setDate(initialDate); }
    } finally { setBookingBusy(false); }
  }
  async function block(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const fields = new FormData(form);
    if (await send({ action: "block", date: fields.get("date"), start: fields.get("start"), end: fields.get("end"), reason: fields.get("reason") }, "Período bloqueado.")) form.reset();
  }
  async function saveConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!data) return;
    await send({ action: "config", config: data.config }, "Configuração salva. Sessões existentes permanecem visíveis.");
  }
  const config = data?.config;
  const sessions = data?.sessions.filter(s => s.date === date).sort((a, b) => a.time.localeCompare(b.time)) || [];
  const guidePending = sessions.filter(s => isInsurance(s) && !s.authorizationCode?.trim() && !s.status.startsWith("Cancelado") && s.status !== "Não Compareceu");
  const paymentPending = sessions.filter(s => isInsurance(s) && s.status === "Realizado" && !!s.authorizationCode?.trim() && !s.paymentReview);
  const blocks = data?.blocks.filter(b => b.date === date).sort((a, b) => a.start.localeCompare(b.start)) || [];
  const day = config?.days[dayOf(date)];
  const slots: string[] = [];
  if (day?.active) for (let n = minute(day.start); n + config!.duration <= minute(day.end); n += config!.duration) slots.push(clock(n));
  const otherTimes = [...new Set(sessions.filter(s => !slots.includes(s.time)).map(s => s.time))];
  const allTimes = [...new Set([...slots, ...otherTimes])].sort();
  const weekStart = addDays(date, -((dayOf(date) + 6) % 7));
  function placesFor(targetDate: string) {
    const scheduled = data?.sessions.filter(session => session.date === targetDate && !session.status.startsWith("Cancelado")) || [];
    const clinicSessions = scheduled.filter(session => !session.modality || session.modality === "clinic");
    const ids = [...new Set(clinicSessions.map(session => session.locationId).filter((id): id is string => !!id))];
    const places = ids.map(id => data?.locations.find(location => location.id === id)).filter((location): location is Location => !!location);
    const unspecified = clinicSessions.some(session => !session.locationId || !data?.locations.some(location => location.id === session.locationId));
    return { places, unspecified, count: scheduled.length, homeCount: scheduled.filter(session => session.modality === "home").length, onlineCount: scheduled.filter(session => session.modality === "online").length };
  }
  const dailyPlaces = placesFor(date);
  return <>
    <div className="page-heading"><div><p className="eyebrow">ORGANIZAÇÃO DO CUIDADO</p><h1>Agenda</h1><p className="muted">Horários no fuso de São Paulo · {config?.capacity || 5} pacientes por horário</p></div><button ref={bookingTrigger} className="primary" onClick={openBooking}>+ Novo agendamento</button></div>
    {notice && <div className="success-message" role="status">{notice}<button className="icon-button" onClick={() => setNotice("")} aria-label="Dispensar">×</button></div>}
    <div className="agenda-tabs"><button className={tab === "agenda" ? "selected" : ""} onClick={() => setTab("agenda")}>Agenda diária</button><button className={tab === "bloqueios" ? "selected" : ""} onClick={() => setTab("bloqueios")}>Bloqueios</button>{canConfigure && <button className={tab === "config" ? "selected" : ""} onClick={() => setTab("config")}>Configuração</button>}</div>
    {tab !== "config" && <section className="panel agenda-navigation"><div className="agenda-date-row"><button className="secondary" onClick={() => setDate(addDays(date, -1))} aria-label="Dia anterior">‹</button><input aria-label="Data da agenda" type="date" value={date} onChange={e => setDate(e.target.value)} /><button className="secondary" onClick={() => setDate(addDays(date, 1))} aria-label="Dia seguinte">›</button><button className="secondary" onClick={() => setDate(today())}>Hoje</button></div><h2>{labelDate(date)}</h2><div className="week-strip">{Array.from({ length: 7 }, (_, i) => { const value = addDays(weekStart, i); const summary = placesFor(value); return <button key={value} className={value === date ? "selected" : ""} onClick={() => setDate(value)} title={summary.places.map(place => place.name).join(" · ") || (summary.count ? "Local não informado" : "Sem atendimentos")}><span>{weekdayNames[dayOf(value)]}</span><strong>{value.slice(8)}</strong><i className={summary.places.length > 1 || summary.unspecified ? "agenda-place-dot multiple" : summary.count ? "agenda-place-dot" : "agenda-place-dot empty"} aria-hidden="true" /></button>; })}</div><div className="agenda-day-places"><span className="agenda-day-places-label">Local de atendimento no dia</span>{dailyPlaces.places.length ? <div className="agenda-day-places-list">{dailyPlaces.places.map(place => <div key={place.id} className="agenda-day-place"><strong>{place.name}</strong>{place.address && <small>{place.address}</small>}</div>)}{dailyPlaces.unspecified && <div className="agenda-day-place unspecified"><strong>Há atendimento sem local informado</strong></div>}</div> : <p>{dailyPlaces.count ? "Há atendimentos sem local informado." : "Sem atendimentos agendados; local ainda não definido."}</p>}</div></section>}
    {tab === "agenda" && <>
      <section className="panel agenda-ai-panel" aria-label="Luma na agenda"><div className="agenda-ai-heading"><div><p className="eyebrow">LUMA NA AGENDA</p><h2>Prioridades do dia</h2><p>A Luma revisa os atendimentos deste dia e destaca pendências operacionais.</p></div><button type="button" className="primary" disabled={agendaAiBusy || !sessions.length} onClick={() => void analyzeAgenda()}>{agendaAiBusy ? "Luma está analisando..." : "✦ Pedir análise à Luma"}</button></div>{agendaAiError && <p className="agenda-alert" role="alert">{agendaAiError}</p>}{agendaAiResult && <div className="agenda-ai-result"><p className="agenda-ai-summary">{agendaAiResult.summary}</p>{agendaAiResult.priorities.length ? <div className="agenda-ai-priorities">{agendaAiResult.priorities.map((priority, index) => { const target = sessions.find(session => session.id === priority.sessionId); const patient = target ? patients.find(item => item.id === target.patientId) : null; return <article className={`agenda-ai-priority severity-${priority.severity}`} key={`${priority.sessionId}-${index}`}><span>{target?.time || "—"}</span><div><strong>{priority.title}</strong><small>{patient?.name || "Paciente"} · {priority.reason}</small><p>{priority.action}</p></div>{target && <button type="button" className="secondary" onClick={() => { setSelected(target); setAuthorizationCode(target.authorizationCode || ""); setEditDate(target.date); setEditTime(target.time); }}>Abrir</button>}</article>; })}</div> : <p className="agenda-ai-clear">A Luma não encontrou outras prioridades para este dia.</p>}</div>}</section>
      <section className="panel daily-grid"><div className="section-heading"><div><h2>Atendimentos do dia</h2><p>{sessions.length} sessão(ões) · {blocks.length} bloqueio(s)</p></div></div>{!day?.active && <p className="agenda-alert">Dia sem expediente configurado. Sessões já registradas continuam visíveis.</p>}{!allTimes.length ? <div className="patients-empty"><h2>Sem horários neste dia</h2><p>Escolha outro dia ou ajuste o expediente.</p></div> : allTimes.map(time => { const at = sessions.filter(s => s.time === time); const n = minute(time); const blocked = blocks.filter(b => n < minute(b.end) && n + (config?.duration || 60) > minute(b.start)); return <div className="time-row" key={time}><strong>{time}</strong><div><small>{at.filter(s => !s.status.startsWith("Cancelado") && s.status !== "Não Compareceu").length}/{config?.capacity} vagas ocupadas</small>{blocked.map(b => <div className="block-pill" key={b.id}>Bloqueado · {b.reason}</div>)}{at.map(s => <div className="agenda-session-entry" key={s.id}><button className={`session-card ${statusStyles[s.status]}`} onClick={() => { setSelected(s); setAuthorizationCode(s.authorizationCode || ""); setEditDate(s.date); setEditTime(s.time); }}><span className="agenda-session-patient"><span>{patients.find(p => p.id === s.patientId)?.name || "Paciente não encontrado"}</span>{patients.find(p => p.id === s.patientId)?.pregnant && <span className="agenda-pregnancy-badge" title="Idade gestacional estimada pela data provável do parto na data do atendimento">{gestationalAge(patients.find(p => p.id === s.patientId)?.dueDate, s.date) ? `IG estimada · ${gestationalAge(patients.find(p => p.id === s.patientId)?.dueDate, s.date)}` : "Gestante · DPP não informada"}</span>}</span><small>{s.status}{s.serviceId ? ` · ${data?.services.find(item => item.id === s.serviceId)?.name || "Atendimento"}` : ""}{s.locationId ? ` · ${data?.locations.find(item => item.id === s.locationId)?.name || "Local"}` : ""}{s.recurrenceId ? " · Recorrência" : ""}{s.insurance ? ` · ${s.insurance}` : ""}</small>{paymentLabel(s) && <span className={`agenda-finance-badge ${paymentLabel(s) === "Guia pendente" ? "missing" : paymentLabel(s) === "Conferido" ? "checked" : paymentLabel(s) === "Divergente" ? "divergent" : "pending"}`}>{paymentLabel(s)}</span>}</button><div className="agenda-row-actions">{s.status === "Agendado" && patients.some(p => p.id === s.patientId && p.status !== "Arquivado" && p.status !== "Alta") && <button type="button" className="agenda-confirm-button" disabled={!!confirmingId} onClick={() => void confirmSession(s)}>{confirmingId === s.id ? "Confirmando..." : "Confirmar"}</button>}{patients.some(p => p.id === s.patientId && p.status !== "Arquivado" && p.status !== "Alta") && <Link className="agenda-evolution-link" href={`/pacientes/${encodeURIComponent(s.patientId)}?aba=evolucoes&data=${s.date}`}>+ Cadastrar evolução</Link>}</div></div>)}</div></div>; })}</section>
      {(guidePending.length > 0 || paymentPending.length > 0) && <section className="panel agenda-finance-panel" aria-label="Pendências de guia e pagamento"><div className="section-heading"><div><h2>Guia e pagamento</h2><p>Confira os atendimentos de convênio deste dia.</p></div></div><div className="agenda-finance-pending">{guidePending.length > 0 && <p><strong>{guidePending.length} {guidePending.length === 1 ? "guia pendente" : "guias pendentes"}</strong> · preencha a guia ou senha para relacionar o atendimento ao relatório de pagamento.</p>}{paymentPending.length > 0 && <p><strong>{paymentPending.length} {paymentPending.length === 1 ? "pagamento a conferir" : "pagamentos a conferir"}</strong> · compare com o PDF recebido da fisio e registre o resultado no atendimento.</p>}</div></section>}
    </>}
    {tab === "bloqueios" && <div className="agenda-two-column"><section className="panel agenda-form"><h2>Bloquear período</h2><form onSubmit={block}><label>Data<input name="date" type="date" required defaultValue={date} /></label><div className="form-grid"><label>Início<input name="start" type="time" required defaultValue="07:00" /></label><label>Fim<input name="end" type="time" required defaultValue="08:00" /></label></div><label>Motivo<input name="reason" required maxLength={300} /></label><div className="form-actions"><button className="primary">Adicionar bloqueio</button></div></form></section><section className="panel agenda-form"><h2>Bloqueios de {date.split("-").reverse().join("/")}</h2>{blocks.length ? blocks.map(b => <div className="block-list" key={b.id}><span><strong>{b.start}–{b.end}</strong><br />{b.reason}</span><button className="secondary" onClick={() => send({ action: "unblock", id: b.id }, "Bloqueio removido.")}>Remover</button></div>) : <p className="muted">Nenhum bloqueio nesta data.</p>}</section></div>}
    {tab === "config" && config && <section className="panel agenda-form"><h2>Expediente e capacidade</h2><p className="muted">Alterações valem para novos agendamentos. Sessões já criadas permanecem registradas.</p><form onSubmit={saveConfig}><div className="config-days">{config.days.map((d, i) => <div className="config-day" key={i}><label><input type="checkbox" checked={d.active} onChange={e => setData(current => current && ({ ...current, config: { ...current.config, days: current.config.days.map((day, index) => index === i ? { ...day, active: e.target.checked } : day) } }))} /> {weekdayNames[i]}</label><input aria-label={`Início ${weekdayNames[i]}`} type="time" value={d.start} onChange={e => setData(current => current && ({ ...current, config: { ...current.config, days: current.config.days.map((day, index) => index === i ? { ...day, start: e.target.value } : day) } }))} /><input aria-label={`Fim ${weekdayNames[i]}`} type="time" value={d.end} onChange={e => setData(current => current && ({ ...current, config: { ...current.config, days: current.config.days.map((day, index) => index === i ? { ...day, end: e.target.value } : day) } }))} /></div>)}</div><div className="form-grid"><label>Duração da sessão (minutos)<input type="number" min="15" max="480" value={config.duration} onChange={e => setData({ ...data, config: { ...config, duration: Number(e.target.value) } })} /></label><label>Capacidade por horário<input type="number" min="1" max="100" value={config.capacity} onChange={e => setData({ ...data, config: { ...config, capacity: Number(e.target.value) } })} /></label></div><div className="form-actions"><button className="primary">Salvar configuração</button></div></form></section>}
    <dialog ref={bookingDialog} className="booking-dialog" aria-labelledby="booking-title" onCancel={closeBooking} onClose={() => { setShowForm(false); setPatientView(false); }} onClick={event => { if (event.target === event.currentTarget) closeBooking(); }}>
      <div className="modal-heading"><div><p className="eyebrow">AGENDA</p><h2 id="booking-title">{patientView ? "Cadastrar paciente" : "Novo agendamento"}</h2></div><button type="button" className="icon-button" aria-label="Fechar" onClick={closeBooking}>×</button></div>
      <div className="booking-dialog-content">
        {modalNotice && <p className="booking-notice" role="status">{modalNotice}</p>}
        <div hidden={patientView}>
          <form key={date} onSubmit={book} className="booking-form" noValidate><div className="form-grid"><label>Paciente<select name="patientId" required value={patientId} onChange={e => { const patient = patients.find(p => p.id === e.target.value); setPatientId(e.target.value); const value = patient?.insurance || ""; setBookingInsurance(data?.insurances.includes(value) ? value : ""); if (modality === "home") setVisitAddress(patient?.homeAddress || ""); }}><option value="" disabled>Selecione um paciente</option>{patients.filter(p => p.status !== "Arquivado" && p.status !== "Alta").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><div className="new-patient-action"><button type="button" className="secondary" onClick={() => { setPatientView(true); setPatientFieldsVersion(version => version + 1); setModalNotice(""); }}>+ Cadastrar paciente</button></div>{homeCareEnabled && <label>Modalidade<select name="modality" value={modality} onChange={e => { const next = e.target.value as "clinic" | "home" | "online"; setModality(next); setVisitAddress(next === "home" ? patients.find(patient => patient.id === patientId)?.homeAddress || "" : ""); }}><option value="clinic">Consultório</option><option value="home">Domiciliar</option><option value="online">Online</option></select></label>}<label>Data inicial<input name="date" type="date" required defaultValue={date} onChange={e => { const d = dayOf(e.target.value); setWeekdays([d]); }} /></label><label>Horário<input name="time" type="time" required defaultValue={slots[0] || "07:00"} /></label><label>Local de atendimento<select name="locationId" required={modality === "clinic" && !!data?.locations.some(item => item.active)} disabled={modality !== "clinic"}><option value="">{modality !== "clinic" ? "Não se aplica" : data?.locations.some(item => item.active) ? "Selecione" : "Sem local configurado"}</option>{data?.locations.filter(item => item.active).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Tipo de atendimento<select name="serviceId" required={!!data?.services.some(item => item.active)}><option value="">{data?.services.some(item => item.active) ? "Selecione" : "Duração padrão"}</option>{data?.services.filter(item => item.active).map(item => <option key={item.id} value={item.id}>{item.name} · {item.duration} min</option>)}</select></label><label>Convênio<select name="insurance" required={!!data?.insurances.length} value={bookingInsurance} onChange={e => setBookingInsurance(e.target.value)}><option value="">{data?.insurances.length ? "Selecione" : "Nenhum convênio configurado"}</option>{data?.insurances.map(name => <option key={name} value={name}>{name}</option>)}</select></label><label>Quantidade total de sessões<input name="count" type="number" min="1" max="260" defaultValue="1" required /></label></div>{modality === "home" && <fieldset className="booking-home-fields"><legend>Dados da visita</legend><label>Endereço da visita<div className="booking-address-row"><input name="visitAddress" required maxLength={300} autoComplete="street-address" value={visitAddress} onChange={e => { setVisitAddress(e.target.value); clearRouteEstimate(); }} placeholder="Rua, número, bairro, cidade - UF, CEP" />{visitAddress.trim() && <a className="secondary" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(visitAddress.trim())}`}>Conferir no Maps ↗</a>}</div><small>Inclua número, bairro, cidade e CEP para localizar com precisão.</small><div className="booking-route-tools"><button className="secondary" type="button" disabled={routeBusy || !visitAddress.trim()} onClick={() => void calculateRoute()}>{routeBusy ? "Calculando rota..." : "Calcular da minha localização"}</button>{routeEstimate && <span className="booking-route-estimate"><strong>{(routeEstimate.distanceMeters / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km</strong><span>·</span><span>aprox. {Math.max(1, Math.round(routeEstimate.durationSeconds / 60))} min</span></span>}</div>{routeError && <small className="booking-route-error" role="alert">{routeError}</small>}{routeEstimate && <small className="booking-route-credit">Rota calculada por openrouteservice e dados © OpenStreetMap contributors.</small>}</label><label>Taxa de deslocamento (R$)<input name="travelFee" inputMode="decimal" maxLength={10} placeholder="Ex.: 20,00" value={travelFee} onChange={event => setTravelFee(event.target.value)} />{routeEstimate && <span className="booking-fee-suggestion"><span><strong>Sugestão: {suggestedTravelFee(routeEstimate.distanceMeters).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong><small>Estimativa de R$ 2,00/km, mínimo de R$ 10,00 e arredondamento para R$ 5,00.</small></span><button type="button" onClick={() => setTravelFee(suggestedTravelFee(routeEstimate.distanceMeters).toFixed(2).replace(".", ","))}>Aplicar valor</button></span>}</label><small>O endereço será copiado para o agendamento e permanecerá no histórico.</small></fieldset>}<label>Número da guia / senha de autorização<input name="authorizationCode" maxLength={80} autoComplete="off" placeholder="Informe se houver autorização do convênio" /></label><label>Observações<textarea name="notes" maxLength={2000} rows={3} /></label><fieldset><legend>Dias da recorrência semanal (para mais de uma sessão)</legend><div className="weekday-options">{weekdayNames.map((name, i) => <label key={name}><input type="checkbox" checked={weekdays.includes(i)} onChange={e => setWeekdays(current => e.target.checked ? [...current, i] : current.filter(d => d !== i))} /> {name}</label>)}</div></fieldset>{modalNotice && <p className="booking-footer-notice" role="alert">{modalNotice}</p>}<div className="form-actions"><button type="button" className="secondary" disabled={bookingBusy} onClick={closeBooking}>Cancelar</button><button className="primary" disabled={bookingBusy}>{bookingBusy ? "Salvando..." : "Salvar agendamento"}</button></div></form>
        </div>
        <div hidden={!patientView}>
          <p className="muted">Cadastre o paciente e volte ao agendamento com os dados preenchidos.</p>
          <form onSubmit={registerPatient} className="booking-form"><PatientFields key={patientFieldsVersion} prefix="booking-patient" /><div className="form-actions"><button type="button" className="secondary" onClick={() => { setPatientView(false); setModalNotice(""); }}>Voltar</button><button className="primary">Salvar paciente</button></div></form>
        </div>
      </div>
    </dialog>
    {selected && <dialog open className="agenda-dialog"><div className="modal-heading"><h2>{patients.find(p => p.id === selected.patientId)?.name || "Atendimento"}</h2><button className="icon-button" onClick={() => setSelected(null)} aria-label="Fechar">×</button></div><p className="muted">{selected.date.split("-").reverse().join("/")} às {selected.time} · {selected.duration} min · {modalityLabel(selected)}</p>{selected.modality === "home" && selected.visitAddress && <div className="agenda-visit-address"><div><small>Endereço da visita</small><strong>{selected.visitAddress}</strong>{!!selected.travelFeeCents && <span>Taxa de deslocamento: {(selected.travelFeeCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</span>}</div><a className="secondary" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selected.visitAddress)}`}>Abrir no Maps ↗</a></div>}{selected.modality === "home" && patients.some(p => p.id === selected.patientId && p.status !== "Arquivado" && p.status !== "Alta") && <div className="agenda-home-record-actions"><Link className="primary" href={`/pacientes/${encodeURIComponent(selected.patientId)}?aba=evolucao-domiciliar&data=${selected.date}`}>Iniciar atendimento domiciliar</Link><Link className="secondary" href={`/pacientes/${encodeURIComponent(selected.patientId)}?aba=avaliacao-domiciliar&data=${selected.date}`}>Abrir avaliação</Link></div>}{homeCareEnabled && <VisitDetailsEditor key={`visit-${selected.id}`} session={selected} locations={data?.locations || []} onSave={async values => { const ok = await send({ action: "visitDetails", id: selected.id, ...values }, "Modalidade e local atualizados."); if (ok) setSelected({ ...selected, modality: values.modality as Session["modality"], locationId: values.modality === "clinic" ? values.locationId : "", visitAddress: values.modality === "home" ? values.visitAddress.trim() : "", travelFeeCents: values.modality === "home" && values.travelFee ? Math.round(Number(values.travelFee.replace(",", ".")) * 100) : 0 }); return ok; }} />}{selected.insurance && <p className="muted">Convênio: {selected.insurance}</p>}{selected.authorizationCode && <p className="muted">Guia / autorização: {selected.authorizationCode}</p>}{selected.notes && <p className="muted">{selected.notes}</p>}{patients.find(p => p.id === selected.patientId)?.status !== "Alta" && <form className="agenda-authorization-form" onSubmit={async e => { e.preventDefault(); if (await send({ action: "authorization", id: selected.id, authorizationCode }, "Guia / autorização atualizada.")) setSelected({ ...selected, authorizationCode: authorizationCode.trim(), paymentReview: authorizationCode.trim() === selected.authorizationCode ? selected.paymentReview : undefined }); }}><label>Guia / senha de autorização<input value={authorizationCode} maxLength={80} onChange={e => setAuthorizationCode(e.target.value)} placeholder="Número da guia ou senha" /></label><button className="secondary" type="submit">Salvar guia</button></form>}{selected.status === "Realizado" && isInsurance(selected) && !!selected.authorizationCode?.trim() && <PaymentReviewEditor key={selected.id} session={selected} onSave={async (status, amount) => { const ok = await send({ action: "paymentReview", id: selected.id, status, amount }, "Conferência do pagamento atualizada."); if (ok) setSelected({ ...selected, paymentReview: status === "Pendente" ? undefined : { status: status as "Conferido" | "Divergente", amountCents: amount ? Math.round(Number(amount.replace(",", ".")) * 100) : null, reviewedAt: new Date().toISOString(), reviewedBy: "" } }); return ok; }} />}{patients.find(p => p.id === selected.patientId)?.status !== "Alta" && <label>Status<select value={selected.status} onChange={async e => { const status = e.target.value as Status; if (await send({ action: "status", id: selected.id, status }, "Status atualizado.")) setSelected({ ...selected, status }); }}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>}{patients.some(p => p.id === selected.patientId && p.status !== "Arquivado" && p.status !== "Alta") && <Link className="agenda-evolution-link agenda-dialog-evolution" href={`/pacientes/${encodeURIComponent(selected.patientId)}?aba=evolucoes&data=${selected.date}`}>+ Cadastrar evolução</Link>}{patients.find(p => p.id === selected.patientId)?.status !== "Alta" && <form onSubmit={async e => { e.preventDefault(); if (await send({ action: "reschedule", id: selected.id, date: editDate, time: editTime }, "Sessão reagendada.") ) { setSelected(null); setDate(editDate); } }}><h3>Reagendar esta sessão</h3><div className="form-grid"><label>Data<input type="date" required value={editDate} onChange={e => setEditDate(e.target.value)} /></label><label>Horário<input type="time" required value={editTime} onChange={e => setEditTime(e.target.value)} /></label></div><div className="form-actions"><button className="secondary" type="button" onClick={() => setSelected(null)}>Fechar</button><button className="primary">Reagendar</button></div></form>}{patients.find(p => p.id === selected.patientId)?.status === "Alta" && <p className="muted agenda-discharged-note">Paciente com alta. Este atendimento permanece no histórico para consulta.</p>}</dialog>}
  </>;
}

function PaymentReviewEditor({ session, onSave }: { session: Session; onSave: (status: string, amount: string) => Promise<boolean> }) {
  const [status, setStatus] = useState(session.paymentReview?.status || "Pendente");
  const [amount, setAmount] = useState(session.paymentReview?.amountCents == null ? "" : (session.paymentReview.amountCents / 100).toFixed(2).replace(".", ","));
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    try { await onSave(status, amount); }
    finally { setBusy(false); }
  }
  return <form className="agenda-payment-form" onSubmit={submit}><h3>Conferência do pagamento</h3><p>Compare a guia com o PDF de pagamento recebido da fisio. Este registro é manual.</p><div className="form-grid"><label>Situação<select value={status} onChange={event => setStatus(event.target.value)}><option value="Pendente">Aguardando conferência</option><option value="Conferido">Conferido no relatório</option><option value="Divergente">Divergência encontrada</option></select></label><label>Valor no relatório (R$), se houver<input type="text" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} placeholder="Ex.: 120,50" maxLength={10} /></label></div><button className="secondary" disabled={busy}>{busy ? "Salvando..." : "Salvar conferência"}</button>{session.paymentReview?.reviewedAt && <small>Última conferência: {new Date(session.paymentReview.reviewedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</small>}</form>;
}

function VisitDetailsEditor({ session, locations, onSave }: { session: Session; locations: Location[]; onSave: (values: { modality: string; locationId: string; visitAddress: string; travelFee: string }) => Promise<boolean> }) {
  const [modality, setModality] = useState<"clinic" | "home" | "online">(session.modality || "clinic");
  const [locationId, setLocationId] = useState(session.locationId || "");
  const [visitAddress, setVisitAddress] = useState(session.visitAddress || "");
  const [travelFee, setTravelFee] = useState(session.travelFeeCents ? (session.travelFeeCents / 100).toFixed(2).replace(".", ",") : "");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    try { await onSave({ modality, locationId, visitAddress, travelFee }); }
    finally { setBusy(false); }
  }
  return <form className="agenda-visit-editor" onSubmit={submit}><h3>Modalidade e local</h3><div className="form-grid"><label>Modalidade<select value={modality} onChange={event => setModality(event.target.value as "clinic" | "home" | "online")}><option value="clinic">Consultório</option><option value="home">Domiciliar</option><option value="online">Online</option></select></label>{modality === "clinic" && <label>Local<select value={locationId} required={locations.some(item => item.active)} onChange={event => setLocationId(event.target.value)}><option value="">Selecione</option>{locations.filter(item => item.active).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}</div>{modality === "home" && <div className="form-grid"><label>Endereço da visita<input value={visitAddress} required maxLength={300} onChange={event => setVisitAddress(event.target.value)} /></label><label>Taxa de deslocamento (R$)<input value={travelFee} inputMode="decimal" maxLength={10} placeholder="Ex.: 20,00" onChange={event => setTravelFee(event.target.value)} /></label></div>}<button className="secondary" disabled={busy}>{busy ? "Salvando..." : "Salvar modalidade e local"}</button></form>;
}
