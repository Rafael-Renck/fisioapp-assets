"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "../../components/icon";
import type { Patient, Session } from "../../lib/store";

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const dateLabel = (value: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "short", day: "2-digit", month: "2-digit" }).format(new Date(`${value}T12:00:00Z`));
const active = (session: Session) => !session.status.startsWith("Cancelado") && session.status !== "Não Compareceu";

export default function HomeCarePage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [patientResponse, agendaResponse] = await Promise.all([fetch("/api/patients", { cache: "no-store" }), fetch("/api/agenda", { cache: "no-store" })]);
      if (!patientResponse.ok || !agendaResponse.ok) throw new Error("Não foi possível carregar as visitas.");
      const [patientData, agendaData] = await Promise.all([patientResponse.json(), agendaResponse.json()]);
      setPatients(Array.isArray(patientData) ? patientData : []);
      setSessions(Array.isArray(agendaData?.sessions) ? agendaData.sessions : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível carregar as visitas."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const currentDate = today();
  const visits = useMemo(() => sessions.filter(session => session.modality === "home" && active(session)).sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)), [sessions]);
  const upcoming = visits.filter(session => session.date >= currentDate);
  const todayVisits = upcoming.filter(session => session.date === currentDate);
  const expectedFees = upcoming.reduce((sum, session) => sum + (session.travelFeeCents || 0), 0);
  const withoutAddress = patients.filter(patient => patient.status !== "Arquivado" && patient.status !== "Alta" && !patient.homeAddress?.trim()).length;
  const patientName = (id: string) => patients.find(patient => patient.id === id)?.name || "Paciente não encontrado";

  return <div className="home-care-page">
    <div className="page-heading">
      <div><p className="eyebrow">CUIDADO ONDE O PACIENTE ESTÁ</p><h1>Atendimento domiciliar</h1><p className="muted">Organize visitas, endereços e deslocamentos em um só lugar.</p></div>
      <Link className="primary" href="/agenda?novo=1"><Icon name="plus" size={17} /> Nova visita</Link>
    </div>
    {error && <p className="agenda-alert" role="alert">{error} <button type="button" className="secondary" onClick={() => void load()}>Tentar novamente</button></p>}
    <section className="home-care-metrics" aria-label="Resumo das visitas">
      <article className="panel"><small>Visitas hoje</small><strong>{todayVisits.length}</strong><span>{todayVisits.length === 1 ? "atendimento" : "atendimentos"}</span></article>
      <article className="panel"><small>Próximas visitas</small><strong>{upcoming.length}</strong><span>agendadas</span></article>
      <article className="panel"><small>Taxas previstas</small><strong>{(expectedFees / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</strong><span>nas visitas futuras</span></article>
      <article className="panel"><small>Cadastros sem endereço</small><strong>{withoutAddress}</strong><Link href="/pacientes">Revisar pacientes <Icon name="arrow" size={14} /></Link></article>
    </section>
    <section className="panel home-care-visits">
      <div className="section-heading"><div><h2>Próximas visitas</h2><p>Consulte o endereço, o deslocamento e abra o atendimento pela agenda.</p></div><Link className="home-care-heading-link" href="/agenda">Ver agenda completa</Link></div>
      {loading ? <p className="home-care-loading muted">Carregando visitas...</p> : upcoming.length ? <div className="home-care-visit-list">{upcoming.slice(0, 20).map(session => <article key={session.id}><time><strong>{session.time}</strong><span>{dateLabel(session.date)}</span></time><div><strong>{patientName(session.patientId)}</strong><span>{session.visitAddress || "Endereço não informado"}</span>{!!session.travelFeeCents && <small>Deslocamento: {(session.travelFeeCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</small>}</div><div className="home-care-visit-actions">{session.visitAddress && <a className="secondary" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(session.visitAddress)}`}>Maps ↗</a>}<Link className="secondary" href={`/agenda?data=${session.date}&atendimento=${session.id}`}>Abrir</Link></div></article>)}</div> : <div className="patients-empty home-care-empty"><span className="large-icon"><Icon name="home" size={34} /></span><h2>Nenhuma visita futura</h2><p>Ao criar um agendamento domiciliar, os dados da visita aparecerão aqui.</p><Link className="primary" href="/agenda?novo=1"><Icon name="plus" size={16} /> Agendar visita</Link></div>}
    </section>
    <section className="panel home-care-foundation">
      <div className="home-care-foundation-icon"><Icon name="calendar" size={23} /></div>
      <div><p className="eyebrow">ROTINA DOMICILIAR</p><h2>Prepare os próximos atendimentos</h2><p className="muted">Revise os endereços dos pacientes e mantenha os horários organizados antes de sair.</p></div>
      <div className="home-care-actions"><Link className="secondary" href="/pacientes">Ver pacientes</Link><Link className="secondary" href="/agenda">Abrir agenda</Link></div>
    </section>
  </div>;
}
