"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Icon } from "./icon";
import { PelvisViewer } from "./pelvis-viewer";
import { OrthopedicAssessmentForm, StrengthAssessmentForm } from "./trauma-record-forms";
import { HomeAssessmentForm, HomeEvolutionForm } from "./home-care-record-forms";
import type { AnamnesisData, ClinicalEntry, ClinicalFormsConfig, ClinicalReportData, EvolutionData, HomeAssessmentData, HomeEvolutionData, Location, OrthopedicAssessmentData, Patient, Profile, Service, Session, StrengthAssessmentData, TreatmentPlanData } from "../lib/store";

type RecordData = { patient: Patient; entries: ClinicalEntry[]; appointments: Session[]; locations: Location[]; services: Service[]; profile: Profile; currentUserName: string; clinicalRecordMode: "pelvic" | "trauma_orthopedics" | "both"; clinicalFormsConfig: ClinicalFormsConfig; homeCareEnabled: boolean };
type Tab = "overview" | "anamnesis" | "evolutions" | "plan" | "reports" | "pelvis" | "orthopedic" | "strength" | "homeAssessment" | "homeEvolution";
type AnamnesisEntry = Extract<ClinicalEntry, { kind: "anamnesis" }>;
type EvolutionEntry = Extract<ClinicalEntry, { kind: "evolution" }>;
type PlanEntry = Extract<ClinicalEntry, { kind: "plan" }>;
type ReportEntry = Extract<ClinicalEntry, { kind: "report" }>;
type OrthopedicEntry = Extract<ClinicalEntry, { kind: "orthopedic_assessment" }>;
type StrengthEntry = Extract<ClinicalEntry, { kind: "strength_assessment" }>;
type HomeAssessmentEntry = Extract<ClinicalEntry, { kind: "home_assessment" }>;
type HomeEvolutionEntry = Extract<ClinicalEntry, { kind: "home_evolution" }>;
const pelvicTabs: { key: Tab; label: string }[] = [
  { key: "overview", label: "Visão geral" }, { key: "anamnesis", label: "Anamnese" },
  { key: "evolutions", label: "Evoluções" }, { key: "plan", label: "Plano de tratamento" }, { key: "reports", label: "Laudos" }, { key: "pelvis", label: "Pelve 3D" },
];
const traumaTabs: { key: Tab; label: string }[] = [
  { key: "overview", label: "Visão geral" }, { key: "orthopedic", label: "Avaliação funcional" },
  { key: "strength", label: "Avaliação de força" }, { key: "evolutions", label: "Evoluções" },
  { key: "plan", label: "Plano de tratamento" }, { key: "reports", label: "Laudos" },
];
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const dateLabel = (value: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "long", year: "numeric" }).format(new Date(`${value}T12:00:00Z`));
const timestampLabel = (value: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(value));
const recordLabel = (entry: ClinicalEntry) => entry.kind === "anamnesis" ? "Anamnese" : entry.kind === "evolution" ? "Evolução" : entry.kind === "plan" ? "Plano de tratamento" : entry.kind === "report" ? "Laudo" : entry.kind === "orthopedic_assessment" ? "Avaliação funcional" : entry.kind === "strength_assessment" ? "Avaliação de força" : entry.kind === "home_assessment" ? "Avaliação domiciliar" : "Evolução domiciliar";
const text = (form: FormData, name: string) => String(form.get(name) || "").trim();
const emptyIntervention = () => ({ description: "", frequency: "", dosage: "" });

export function PatientRecord({ id, initialTab = "overview", initialDate }: { id: string; initialTab?: Tab; initialDate?: string }) {
  const [record, setRecord] = useState<RecordData | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiFeedback, setAiFeedback] = useState("");
  const [reportAiBusy, setReportAiBusy] = useState(false);
  const [reportAiFeedback, setReportAiFeedback] = useState("");
  const [anamnesisAiBusy, setAnamnesisAiBusy] = useState(false);
  const [anamnesisAiResult, setAnamnesisAiResult] = useState<{ questions: string[]; attentionPoints: string[] } | null>(null);
  const [anamnesisAiFeedback, setAnamnesisAiFeedback] = useState("");
  const [interventions, setInterventions] = useState<TreatmentPlanData["interventions"]>([emptyIntervention()]);
  useEffect(() => { setTab(initialTab); }, [initialTab, initialDate]);

  const load = useCallback(async () => {
    const response = await fetch(`/api/patients/${encodeURIComponent(id)}/record`, { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Não foi possível carregar o prontuário.");
    const next = result as RecordData;
    setRecord(next);
    const currentPlan = next.entries.find((entry): entry is PlanEntry => entry.kind === "plan");
    setInterventions(currentPlan?.data.interventions.length ? currentPlan.data.interventions : [emptyIntervention()]);
    setError("");
  }, [id]);
  useEffect(() => { load().catch(cause => setError(cause instanceof Error ? cause.message : "Erro ao carregar.")); }, [load]);

  async function save(kind: ClinicalEntry["kind"], data: AnamnesisData | EvolutionData | TreatmentPlanData | ClinicalReportData | OrthopedicAssessmentData | StrengthAssessmentData | HomeAssessmentData | HomeEvolutionData) {
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/patients/${encodeURIComponent(id)}/record`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, data }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível salvar.");
      await load();
      setNotice(kind === "evolution" ? "Evolução registrada." : kind === "anamnesis" ? "Anamnese salva. A versão anterior foi preservada." : kind === "report" ? "Laudo salvo. As versões anteriores permanecem no histórico." : kind === "orthopedic_assessment" ? "Avaliação funcional salva." : kind === "strength_assessment" ? "Avaliação de força salva." : kind === "home_assessment" ? "Avaliação domiciliar salva." : kind === "home_evolution" ? "Evolução domiciliar registrada." : "Plano salvo. A versão anterior foi preservada.");
      return true;
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : "Não foi possível salvar."); return false; }
    finally { setBusy(false); }
  }

  if (error) return <section className="panel record-empty"><h1>Prontuário indisponível</h1><p>{error}</p><Link className="secondary" href="/pacientes">Voltar aos pacientes</Link></section>;
  if (!record) return <div className="record-loading" role="status">Carregando prontuário...</div>;

  const { patient, appointments, entries } = record;
  const anamneses = entries.filter((entry): entry is AnamnesisEntry => entry.kind === "anamnesis");
  const evolutions = entries.filter((entry): entry is EvolutionEntry => entry.kind === "evolution");
  const plans = entries.filter((entry): entry is PlanEntry => entry.kind === "plan");
  const reports = entries.filter((entry): entry is ReportEntry => entry.kind === "report");
  const anamnesis = anamneses[0], plan = plans[0];
  const orthopedicAssessments = entries.filter((entry): entry is OrthopedicEntry => entry.kind === "orthopedic_assessment");
  const strengthAssessments = entries.filter((entry): entry is StrengthEntry => entry.kind === "strength_assessment");
  const homeAssessments = entries.filter((entry): entry is HomeAssessmentEntry => entry.kind === "home_assessment");
  const homeEvolutions = entries.filter((entry): entry is HomeEvolutionEntry => entry.kind === "home_evolution");
  const traumaCareType = /joelho|quadril|ortop|traumato|musculoesquel|esportiv|ombro|coluna|tornozelo/i.test(patient.careType || "");
  const isTrauma = record.clinicalRecordMode === "trauma_orthopedics" || record.clinicalRecordMode === "both" && (patient.clinicalArea === "trauma_orthopedics" || !patient.clinicalArea && traumaCareType);
  const tabs = [...(isTrauma ? traumaTabs : pelvicTabs), ...(record.homeCareEnabled ? [{ key: "homeAssessment" as Tab, label: "Avaliação domiciliar" }, { key: "homeEvolution" as Tab, label: "Evolução domiciliar" }] : [])];
  const archived = patient.status === "Arquivado" || patient.status === "Alta";
  const upcoming = appointments.filter(item => item.date >= today() && !item.status.startsWith("Cancelado") && item.status !== "Não Compareceu").length;

  function submitAnamnesis(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    save("anamnesis", { chiefComplaint: text(form, "chiefComplaint"), currentHistory: text(form, "currentHistory"), pastHistory: text(form, "pastHistory"), medications: text(form, "medications"), physicalExam: text(form, "physicalExam"), goals: text(form, "goals"), proposedTreatment: text(form, "proposedTreatment"), bodyRegions: text(form, "bodyRegions") });
  }
  async function assistAnamnesis(form: HTMLFormElement) {
    const names = ["chiefComplaint", "currentHistory", "pastHistory", "medications", "physicalExam", "bodyRegions", "goals", "proposedTreatment"] as const;
    const anamnesis = Object.fromEntries(names.map(name => [name, (form.elements.namedItem(name) as HTMLTextAreaElement | null)?.value.trim() || ""]));
    setAnamnesisAiBusy(true); setAnamnesisAiFeedback(""); setAnamnesisAiResult(null);
    try {
      const response = await fetch("/api/ai/anamnesis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patientId: id, anamnesis }) });
      const result = await response.json() as { questions?: string[]; attentionPoints?: string[]; error?: string };
      if (!response.ok || (!result.questions?.length && !result.attentionPoints?.length)) throw new Error(result.error || "Não foi possível analisar a anamnese.");
      setAnamnesisAiResult({ questions: result.questions || [], attentionPoints: result.attentionPoints || [] });
      setAnamnesisAiFeedback("Sugestões preparadas com base no que já foi preenchido. Use apenas as que fizerem sentido para a avaliação.");
    } catch (cause) { setAnamnesisAiFeedback(cause instanceof Error ? cause.message : "Não foi possível analisar a anamnese."); }
    finally { setAnamnesisAiBusy(false); }
  }
  async function submitEvolution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, values = new FormData(form);
    if (await save("evolution", { date: text(values, "date"), description: text(values, "description") })) form.reset();
  }
  async function organizeEvolution(form: HTMLFormElement) {
    const description = form.elements.namedItem("description") as HTMLTextAreaElement | null;
    const notes = description?.value.trim() || "";
    setAiBusy(true); setAiFeedback("");
    try {
      const response = await fetch("/api/ai/evolution", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patientId: id, notes }) });
      const result = await response.json() as { draft?: string; warnings?: string[]; error?: string };
      if (!response.ok || !result.draft) throw new Error(result.error || "Não foi possível gerar o rascunho.");
      if (description) { description.value = result.draft; description.focus(); }
      setAiFeedback(result.warnings?.length ? `Rascunho gerado. Revise antes de salvar: ${result.warnings.join(" · ")}` : "Rascunho gerado. Revise o conteúdo antes de salvar.");
    } catch (cause) { setAiFeedback(cause instanceof Error ? cause.message : "Não foi possível gerar o rascunho."); }
    finally { setAiBusy(false); }
  }
  function submitPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    save("plan", {
      diagnosis: text(form, "diagnosis"), startDate: text(form, "startDate"), reviewDate: text(form, "reviewDate"),
      status: text(form, "status") as TreatmentPlanData["status"],
      goals: text(form, "goals").split("\n").map(line => line.trim()).filter(Boolean),
      interventions: interventions.map(item => ({ description: item.description.trim(), frequency: item.frequency.trim(), dosage: item.dosage.trim() })).filter(item => item.description || item.frequency || item.dosage),
    });
  }
  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const element = event.currentTarget, form = new FormData(element);
    if (await save("report", { title: text(form, "title"), date: text(form, "date"), purpose: text(form, "purpose"), assessment: text(form, "assessment"), findings: text(form, "findings"), conclusion: text(form, "conclusion"), recommendations: text(form, "recommendations"), professionalName: text(form, "professionalName"), professionalRegistration: text(form, "professionalRegistration") })) element.reset();
  }
  async function draftReport(form: HTMLFormElement) {
    const value = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | null)?.value.trim() || "";
    setReportAiBusy(true); setReportAiFeedback("");
    try {
      const response = await fetch("/api/ai/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patientId: id, purpose: value("purpose") }) });
      const result = await response.json() as { assessment?: string; findings?: string; conclusion?: string; recommendations?: string; warnings?: string[]; error?: string };
      if (!response.ok || !result.assessment || !result.conclusion) throw new Error(result.error || "Não foi possível gerar o rascunho.");
      for (const name of ["assessment", "findings", "conclusion", "recommendations"] as const) {
        const field = form.elements.namedItem(name) as HTMLTextAreaElement | null;
        if (field) field.value = result[name] || "";
      }
      const assessment = form.elements.namedItem("assessment") as HTMLTextAreaElement | null;
      assessment?.focus();
      setReportAiFeedback(result.warnings?.length ? `Rascunho criado. Revise especialmente: ${result.warnings.join(" · ")}` : "Rascunho criado. Revise todos os campos antes de salvar.");
    } catch (cause) { setReportAiFeedback(cause instanceof Error ? cause.message : "Não foi possível gerar o rascunho."); }
    finally { setReportAiBusy(false); }
  }

  return <div className="record-page">
    <Link href="/pacientes" className="record-back"><Icon name="arrow" size={16} /> Pacientes</Link>
    <header className="panel record-hero"><span className="record-avatar">{patient.name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toLocaleUpperCase("pt-BR")}</span><div className="record-hero-copy"><p className="eyebrow">{isTrauma ? "PRONTUÁRIO · TRAUMATO E ORTOPEDIA" : "PRONTUÁRIO · FISIOTERAPIA PÉLVICA"}</p><h1>{patient.name}</h1><p>{patient.id} {patient.careType && patient.careType !== "Default" ? `· ${patient.careType}` : ""}{patient.status === "Alta" && patient.dischargedAt ? ` · Alta em ${timestampLabel(patient.dischargedAt)}` : ""}</p></div><span className={`record-status ${archived ? "archived" : ""}`}>{patient.status === "Alta" ? "Alta" : archived ? "Arquivado" : "Ativo"}</span></header>
    <div className="record-tabs" role="tablist" aria-label="Seções do prontuário">{tabs.map(item => <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} className={tab === item.key ? "selected" : ""} onClick={() => { setTab(item.key); setNotice(""); }}>{item.label}</button>)}</div>
    {notice && <div className="success-message record-notice" role="status"><Icon name="check" size={17} />{notice}<button className="icon-button" onClick={() => setNotice("")} aria-label="Fechar aviso"><Icon name="close" size={15} /></button></div>}
    {archived && tab !== "overview" && <p className="agenda-alert">Paciente inativo. O prontuário está disponível para consulta; reative o cadastro para adicionar registros.</p>}

    {tab === "overview" && <div className="record-overview">
      <section className="panel record-panel"><div className="record-panel-heading"><h2>Resumo clínico</h2><span>Atualizado conforme os registros</span></div><div className="record-facts"><div><small>{isTrauma ? "Última avaliação" : "Queixa principal"}</small><strong>{isTrauma ? orthopedicAssessments[0] ? `${orthopedicAssessments[0].data.joint} · ${dateLabel(orthopedicAssessments[0].data.date)}` : "Ainda não registrada" : anamnesis?.data.chiefComplaint || "Ainda não informada"}</strong></div><div><small>Diagnóstico fisioterapêutico</small><strong>{isTrauma ? orthopedicAssessments[0]?.data.diagnosis || strengthAssessments[0]?.data.diagnosis || plan?.data.diagnosis || "Ainda não informado" : plan?.data.diagnosis || "Plano ainda não cadastrado"}</strong></div><div><small>Última evolução</small><strong>{evolutions[0] ? dateLabel(evolutions[0].data.date) : "Nenhuma evolução"}</strong></div><div><small>Próximos atendimentos</small><strong>{upcoming}</strong></div></div></section>
      <section className="panel record-panel"><div className="record-panel-heading"><h2>Dados do paciente</h2><Link href="/pacientes">Editar cadastro</Link></div><dl className="record-details"><div><dt>Telefone</dt><dd>{patient.phone || "Não informado"}</dd></div><div><dt>E-mail</dt><dd>{patient.email || "Não informado"}</dd></div><div><dt>Convênio</dt><dd>{patient.insurance || "Particular"}</dd></div><div><dt>Nascimento</dt><dd>{patient.birthDate ? dateLabel(patient.birthDate) : "Não informado"}</dd></div>{patient.pregnant && <>{patient.babyName && <div><dt>Bebê</dt><dd>{patient.babyName}</dd></div>}<div><dt>DPP</dt><dd>{patient.dueDate ? dateLabel(patient.dueDate) : "Não informada"}</dd></div></>}{patient.referringDoctor && <div><dt>Médico indicador</dt><dd>{patient.referringDoctor}</dd></div>}</dl>{patient.notes && <p className="record-patient-notes">{patient.notes}</p>}</section>
      {record.homeCareEnabled && (patient.homeAddress || patient.caregiverName || patient.homeAccessNotes) && <section className="panel record-panel record-home-summary"><div className="record-panel-heading"><h2>Atendimento domiciliar</h2><Link href="/pacientes">Editar dados</Link></div>{patient.homeAddress && <div className="record-home-address"><small>Endereço</small><strong>{patient.homeAddress}</strong>{patient.homeAddressReference && <span>Referência: {patient.homeAddressReference}</span>}<a className="secondary" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(patient.homeAddress)}`}>Abrir no Maps ↗</a></div>}<dl className="record-details">{patient.caregiverName && <div><dt>Cuidador ou responsável</dt><dd>{patient.caregiverName}</dd></div>}{patient.caregiverPhone && <div><dt>Telefone do responsável</dt><dd>{patient.caregiverPhone}</dd></div>}{patient.homeAccessNotes && <div><dt>Informações de acesso</dt><dd>{patient.homeAccessNotes}</dd></div>}</dl></section>}
      <section className="panel record-panel"><div className="record-panel-heading"><h2>Atendimentos</h2><Link href="/agenda">Abrir agenda</Link></div>{appointments.length ? <div className="record-appointment-list">{appointments.slice(0, 8).map(item => <div key={item.id}><strong>{dateLabel(item.date)} · {item.time}</strong><span>{item.status}{item.serviceId ? ` · ${record.services.find(service => service.id === item.serviceId)?.name || "Atendimento"}` : ""}{item.locationId ? ` · ${record.locations.find(location => location.id === item.locationId)?.name || "Local"}` : ""}</span></div>)}</div> : <p className="muted">Nenhum atendimento registrado para este paciente.</p>}</section>
      <section className="panel record-panel"><div className="record-panel-heading"><h2>Histórico do prontuário</h2><span>{entries.length} registro(s)</span></div>{entries.length ? <div className="record-timeline">{entries.slice(0, 12).map(item => <div key={item.id}><span className="record-timeline-dot" /><div><strong>{recordLabel(item)}</strong><small>{timestampLabel(item.createdAt)}</small></div></div>)}</div> : <p className="muted">Comece pela anamnese ou registre a primeira evolução.</p>}</section>
    </div>}

    {tab === "pelvis" && <PelvisViewer />}

    {tab === "orthopedic" && isTrauma && <OrthopedicAssessmentForm entries={orthopedicAssessments} onSave={save} busy={busy} archived={archived} patientId={patient.id} customFields={record.clinicalFormsConfig.orthopedic} />}
    {tab === "strength" && isTrauma && <StrengthAssessmentForm entries={strengthAssessments} onSave={save} busy={busy} archived={archived} professionalName={record.profile.displayName || record.currentUserName} patientId={patient.id} customFields={record.clinicalFormsConfig.strength} />}

    {tab === "homeAssessment" && record.homeCareEnabled && <HomeAssessmentForm patientId={id} entries={homeAssessments} onSave={save} busy={busy} archived={archived} initialDate={initialDate} />}
    {tab === "homeEvolution" && record.homeCareEnabled && <HomeEvolutionForm patientId={id} entries={homeEvolutions} onSave={save} busy={busy} archived={archived} initialDate={initialDate} />}

    {tab === "anamnesis" && <section className="panel record-panel record-editor"><div className="record-panel-heading"><div><h2>Anamnese</h2><p>{anamnesis ? `Última versão: ${timestampLabel(anamnesis.createdAt)}` : "Registre a avaliação inicial do paciente."}</p></div></div><form key={anamnesis?.id || "new"} className="record-form" onSubmit={submitAnamnesis}><div className="record-ai-anamnesis"><div><strong>Luma na anamnese</strong><small>A Luma analisa os campos preenchidos e sugere perguntas complementares. Nada é alterado ou salvo automaticamente.</small></div><button type="button" className="secondary record-ai-button" disabled={anamnesisAiBusy || archived} onClick={event => void assistAnamnesis(event.currentTarget.form!)}>{anamnesisAiBusy ? "Luma está analisando..." : "✦ Pedir sugestões à Luma"}</button></div>{anamnesisAiFeedback && <p className="record-ai-feedback" role="status">{anamnesisAiFeedback}</p>}{anamnesisAiResult && <aside className="record-ai-suggestions"><div><strong>Perguntas sugeridas</strong>{anamnesisAiResult.questions.length ? <ol>{anamnesisAiResult.questions.map((question, index) => <li key={`${index}-${question}`}>{question}</li>)}</ol> : <p>Nenhuma pergunta adicional.</p>}</div>{anamnesisAiResult.attentionPoints.length > 0 && <div><strong>Pontos para conferir</strong><ul>{anamnesisAiResult.attentionPoints.map((point, index) => <li key={`${index}-${point}`}>{point}</li>)}</ul></div>}</aside>}<label>Queixa principal <span>*</span><textarea name="chiefComplaint" required maxLength={5000} rows={3} defaultValue={anamnesis?.data.chiefComplaint || ""} /></label><label>História da condição atual<textarea name="currentHistory" maxLength={5000} rows={4} defaultValue={anamnesis?.data.currentHistory || ""} /></label><label>História pregressa<textarea name="pastHistory" maxLength={5000} rows={3} defaultValue={anamnesis?.data.pastHistory || ""} /></label><label>Medicamentos<textarea name="medications" maxLength={5000} rows={2} defaultValue={anamnesis?.data.medications || ""} /></label><label>Exame físico<textarea name="physicalExam" maxLength={5000} rows={4} defaultValue={anamnesis?.data.physicalExam || ""} /></label><label>Partes do corpo envolvidas<textarea name="bodyRegions" maxLength={5000} rows={2} defaultValue={anamnesis?.data.bodyRegions || ""} /></label><label>Objetivos<textarea name="goals" maxLength={5000} rows={3} defaultValue={anamnesis?.data.goals || ""} /></label><label>Plano de tratamento proposto<textarea name="proposedTreatment" maxLength={5000} rows={3} defaultValue={anamnesis?.data.proposedTreatment || ""} /></label><div className="record-form-actions"><small>Salvar cria uma nova versão e preserva as anteriores.</small><button className="primary" disabled={busy || archived}>{busy ? "Salvando..." : "Salvar anamnese"}</button></div></form>{anamneses.length > 1 && <details className="record-versions"><summary>Ver versões anteriores ({anamneses.length - 1})</summary>{anamneses.slice(1).map(entry => <article key={entry.id}><strong>{timestampLabel(entry.createdAt)}</strong><p>Queixa principal: {entry.data.chiefComplaint}</p><p>História atual: {entry.data.currentHistory || "—"}</p><p>História pregressa: {entry.data.pastHistory || "—"}</p><p>Medicamentos: {entry.data.medications || "—"}</p><p>Exame físico: {entry.data.physicalExam || "—"}</p><p>Partes do corpo: {entry.data.bodyRegions || "—"}</p><p>Objetivos: {entry.data.goals || "—"}</p><p>Plano proposto: {entry.data.proposedTreatment || "—"}</p></article>)}</details>}</section>}

    {tab === "evolutions" && <div className="record-evolutions"><section className="panel record-panel record-editor"><div className="record-panel-heading"><div><h2>Nova evolução</h2><p>Descreva a sessão e a resposta do paciente.</p></div></div><form key={initialDate || "today"} className="record-form" onSubmit={submitEvolution}><label>Data do atendimento <span>*</span><input name="date" type="date" required defaultValue={initialDate || today()} /></label><label>Descrição da evolução <span>*</span><textarea name="description" required maxLength={10000} rows={7} placeholder="Escreva tópicos ou registre observações, intervenções e resposta ao tratamento." /></label><div className="record-ai-actions"><button type="button" className="secondary record-ai-button" disabled={aiBusy || archived} onClick={event => void organizeEvolution(event.currentTarget.form!)}>{aiBusy ? "Luma está organizando..." : "✦ Organizar com a Luma"}</button><small>A Luma apenas organiza o texto informado. Revise antes de registrar.</small></div>{aiFeedback && <p className="record-ai-feedback" role="status">{aiFeedback}</p>}<div className="record-form-actions"><small>O registro será preservado com data e hora de criação.</small><button className="primary" disabled={busy || archived}>{busy ? "Salvando..." : "Registrar evolução"}</button></div></form></section><section className="record-evolution-list"><h2>Histórico de evoluções <span>{evolutions.length}</span></h2>{evolutions.length ? evolutions.map(entry => <article className="panel record-evolution-card" key={entry.id}><div><strong>{dateLabel(entry.data.date)}</strong><small>Registrado em {timestampLabel(entry.createdAt)}</small></div><p>{entry.data.description}</p></article>) : <div className="panel record-empty"><p>Nenhuma evolução registrada.</p></div>}</section></div>}

    {tab === "plan" && <section className="panel record-panel record-editor"><div className="record-panel-heading"><div><h2>Plano de tratamento</h2><p>{plan ? `Última versão: ${timestampLabel(plan.createdAt)}` : "Defina diagnóstico, metas e intervenções."}</p></div></div><form key={plan?.id || "new"} className="record-form" onSubmit={submitPlan}><label>Diagnóstico fisioterapêutico <span>*</span><textarea name="diagnosis" required maxLength={5000} rows={3} defaultValue={plan?.data.diagnosis || ""} /></label><div className="record-form-row"><label>Início <span>*</span><input name="startDate" type="date" required defaultValue={plan?.data.startDate || today()} /></label><label>Reavaliação<input name="reviewDate" type="date" defaultValue={plan?.data.reviewDate || ""} /></label><label>Estado<select name="status" defaultValue={plan?.data.status || "Ativo"}><option>Ativo</option><option>Pausado</option><option>Concluído</option></select></label></div><label>Metas <small>Uma por linha</small><textarea name="goals" maxLength={16000} rows={4} defaultValue={plan?.data.goals.join("\n") || ""} /></label><div className="record-interventions"><div className="record-panel-heading"><h3>Intervenções</h3><button type="button" className="secondary" onClick={() => setInterventions(current => [...current, emptyIntervention()])} disabled={archived}>+ Adicionar</button></div>{interventions.map((item, index) => <div className="record-intervention-row" key={index}><label>Intervenção<input value={item.description} maxLength={500} onChange={event => setInterventions(current => current.map((value, i) => i === index ? { ...value, description: event.target.value } : value))} /></label><label>Frequência<input value={item.frequency} maxLength={120} placeholder="2x/semana" onChange={event => setInterventions(current => current.map((value, i) => i === index ? { ...value, frequency: event.target.value } : value))} /></label><label>Séries e repetições<input value={item.dosage} maxLength={120} placeholder="3 x 10" onChange={event => setInterventions(current => current.map((value, i) => i === index ? { ...value, dosage: event.target.value } : value))} /></label><button type="button" className="icon-button" aria-label={`Remover intervenção ${index + 1}`} onClick={() => setInterventions(current => current.length === 1 ? [emptyIntervention()] : current.filter((_, i) => i !== index))} disabled={archived}><Icon name="close" size={17} /></button></div>)}</div><div className="record-form-actions"><small>Salvar cria uma nova versão e preserva as anteriores.</small><button className="primary" disabled={busy || archived}>{busy ? "Salvando..." : "Salvar plano"}</button></div></form>{plans.length > 1 && <details className="record-versions"><summary>Ver versões anteriores ({plans.length - 1})</summary>{plans.slice(1).map(entry => <article key={entry.id}><strong>{timestampLabel(entry.createdAt)} · {entry.data.status}</strong><p>Diagnóstico: {entry.data.diagnosis}</p><p>Metas: {entry.data.goals.join("; ") || "—"}</p><p>Intervenções: {entry.data.interventions.map(item => `${item.description} (${item.frequency}; ${item.dosage})`).join("; ") || "—"}</p></article>)}</details>}</section>}
    {tab === "reports" && <div className="record-reports"><section className="panel record-panel record-editor"><div className="record-panel-heading"><div><h2>Novo laudo</h2><p>Escreva o documento com base na avaliação do paciente. Cada emissão fica preservada no prontuário.</p></div></div><form className="record-form" onSubmit={submitReport}><div className="record-form-row"><label>Título <span>*</span><input name="title" required maxLength={160} defaultValue="Laudo fisioterapêutico" /></label><label>Data do laudo <span>*</span><input name="date" type="date" required defaultValue={today()} /></label></div><label>Finalidade<textarea name="purpose" maxLength={3000} rows={2} placeholder="Motivo da emissão e destinatário, se necessário." /></label><div className="record-ai-report"><div><strong>Rascunho assistido pela Luma</strong><small>Usa anamnese, plano e evoluções deste prontuário. Nada será salvo automaticamente.</small></div><button type="button" className="secondary record-ai-button" disabled={reportAiBusy || archived} onClick={event => void draftReport(event.currentTarget.form!)}>{reportAiBusy ? "Luma está preparando..." : "✦ Criar rascunho com a Luma"}</button></div>{reportAiFeedback && <p className="record-ai-feedback" role="status">{reportAiFeedback}</p>}<label>Avaliação fisioterapêutica <span>*</span><textarea name="assessment" required maxLength={10000} rows={5} placeholder="Descreva a avaliação realizada e os dados relevantes." /></label><label>Achados clínicos<textarea name="findings" maxLength={10000} rows={5} placeholder="Registre os achados observados." /></label><label>Conclusão <span>*</span><textarea name="conclusion" required maxLength={10000} rows={5} placeholder="Registre a conclusão profissional." /></label><label>Orientações<textarea name="recommendations" maxLength={10000} rows={4} placeholder="Conduta, recomendações ou encaminhamentos, se houver." /></label><div className="record-form-row"><label>Nome do profissional <span>*</span><input name="professionalName" required maxLength={160} defaultValue={record.profile.displayName || record.currentUserName} /></label><label>Registro profissional <span>*</span><input name="professionalRegistration" required maxLength={80} defaultValue={record.profile.registration || ""} placeholder="CREFITO / número" /></label></div><div className="record-form-actions"><small>O laudo pode ser impresso ou salvo em PDF depois de registrado.</small><button className="primary" disabled={busy || archived}>{busy ? "Salvando..." : "Salvar laudo"}</button></div></form></section><section className="record-report-list"><h2>Laudos registrados <span>{reports.length}</span></h2>{reports.length ? reports.map(entry => <article className="panel record-report-card" key={entry.id}><div><strong>{entry.data.title}</strong><small>{dateLabel(entry.data.date)} · Registrado em {timestampLabel(entry.createdAt)}</small><small>{entry.data.professionalName} · {entry.data.professionalRegistration}</small></div><p>{entry.data.conclusion}</p><Link className="secondary" href={`/pacientes/${encodeURIComponent(id)}/laudos/${encodeURIComponent(entry.id)}`}>Abrir laudo</Link></article>) : <div className="panel record-empty"><p>Nenhum laudo registrado.</p></div>}</section></div>}
  </div>;
}
