"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import type { ClinicalEntry, ClinicalFormField, OrthopedicAssessmentData, StrengthAssessmentData } from "../lib/store";

type OrthoEntry = Extract<ClinicalEntry, { kind: "orthopedic_assessment" }>;
type StrengthEntry = Extract<ClinicalEntry, { kind: "strength_assessment" }>;
type Save = (kind: "orthopedic_assessment" | "strength_assessment", data: OrthopedicAssessmentData | StrengthAssessmentData) => Promise<boolean>;
type Measurement = { key: string; label: string; unit: string };

const kneeMeasurements: Measurement[] = [
  { key: "romFlexion", label: "ADM — flexão", unit: "graus" },
  { key: "romExtension", label: "ADM — extensão (bloqueio)", unit: "graus" },
  { key: "thighPerimetry", label: "Perimetria da coxa", unit: "cm" },
  { key: "extensionStrength", label: "Força de extensão", unit: "kgf" },
  { key: "flexionStrength", label: "Força de flexão", unit: "kgf" },
  { key: "singleHop", label: "Single hop test", unit: "cm" },
  { key: "tripleHop", label: "Triple hop test", unit: "cm" },
  { key: "crossoverHop", label: "Crossover hop test", unit: "cm" },
  { key: "lateralJump", label: "Lateral jump hop test", unit: "s" },
  { key: "timedHop6m", label: "6 m timed hop test", unit: "s" },
  { key: "figure8", label: "Figure 8 test", unit: "s" },
  { key: "uHop", label: "U hop test", unit: "s" },
];
const hipMeasurements: Measurement[] = [
  { key: "romFlexion", label: "ADM — flexão", unit: "graus" },
  { key: "romExternalRotation", label: "ADM — rotação externa", unit: "graus" },
  { key: "romInternalRotation", label: "ADM — rotação interna", unit: "graus" },
  { key: "perimetry", label: "Perimetria", unit: "cm" },
  { key: "gluteusMediusAbduction", label: "Glúteo médio — abdução", unit: "kgf" },
  { key: "gluteusMediusExternalRotation", label: "Glúteo médio — rotação externa", unit: "kgf" },
  { key: "extensionStrength", label: "Força de extensão", unit: "kgf" },
  { key: "flexionStrength", label: "Força de flexão", unit: "kgf" },
  { key: "singleHop", label: "Single hop test", unit: "cm" },
  { key: "tripleHop", label: "Triple hop test", unit: "cm" },
];
const strengthMeasurements = kneeMeasurements.filter(item => ["romFlexion", "romExtension", "thighPerimetry", "extensionStrength", "flexionStrength", "singleHop", "tripleHop", "crossoverHop", "timedHop6m"].includes(item.key));

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const stamp = (value: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(value));
const value = (data: FormData, name: string) => String(data.get(name) || "").trim();
const collect = (data: FormData, fields: Measurement[]) => Object.fromEntries(fields.map(item => [item.key, { right: value(data, `${item.key}_right`), left: value(data, `${item.key}_left`) }]));
const collectCustom = (data: FormData, fields: ClinicalFormField[]) => Object.fromEntries(fields.map(field => [field.id, value(data, `custom_${field.id}`)]));
const lsi = (right: string, left: string) => {
  const r = Number(right.replace(",", ".")), l = Number(left.replace(",", "."));
  return Number.isFinite(r) && Number.isFinite(l) && Math.max(r, l) > 0 ? `${(Math.min(r, l) / Math.max(r, l) * 100).toFixed(1).replace(".", ",")}%` : "—";
};

function MeasurementGrid({ fields, defaults }: { fields: Measurement[]; defaults?: Record<string, { right: string; left: string }> }) {
  const updateLsi = (target: HTMLInputElement) => { const row = target.closest(".trauma-measurement-row"); if (!row) return; const inputs = row.querySelectorAll("input"), output = row.querySelector("output"); if (output) output.textContent = lsi(inputs[0]?.value || "", inputs[1]?.value || ""); };
  return <div className="trauma-measurements"><div className="trauma-measurement-head"><strong>Medida / teste</strong><strong>Direita</strong><strong>Esquerda</strong><strong>LSI</strong></div>{fields.map(item => <div className="trauma-measurement-row" key={item.key}><label><span>{item.label}</span><small>{item.unit}</small></label><input name={`${item.key}_right`} inputMode="decimal" maxLength={30} aria-label={`${item.label}, direita`} defaultValue={defaults?.[item.key]?.right || ""} onInput={event => updateLsi(event.currentTarget)} /><input name={`${item.key}_left`} inputMode="decimal" maxLength={30} aria-label={`${item.label}, esquerda`} defaultValue={defaults?.[item.key]?.left || ""} onInput={event => updateLsi(event.currentTarget)} /><output>{lsi(defaults?.[item.key]?.right || "", defaults?.[item.key]?.left || "")}</output></div>)}</div>;
}

function History({ entries, title, patientId }: { entries: (OrthoEntry | StrengthEntry)[]; title: string; patientId: string }) {
  return entries.length ? <details className="record-versions trauma-history" open><summary>Histórico de {title} ({entries.length})</summary>{entries.map(entry => <article key={entry.id}><div className="trauma-history-heading"><strong>{stamp(entry.createdAt)} · {entry.data.diagnosis}</strong><Link className="secondary" href={`/pacientes/${encodeURIComponent(patientId)}/avaliacoes/${encodeURIComponent(entry.id)}`}>Visualizar e baixar PDF</Link></div><p>{"joint" in entry.data ? `Região: ${entry.data.joint} · ` : ""}Data: {entry.data.date.split("-").reverse().join("/")}</p><div className="trauma-history-values">{Object.entries(entry.data.measurements).filter(([, item]) => item.right || item.left).map(([key, item]) => <span key={key}>{key}: D {item.right || "—"} · E {item.left || "—"} · LSI {lsi(item.right, item.left)}</span>)}</div></article>)}</details> : null;
}

function CustomFields({ fields, defaults }: { fields: ClinicalFormField[]; defaults?: Record<string, string> }) {
  if (!fields.length) return null;
  return <fieldset className="trauma-custom-fields"><legend>Campos personalizados</legend><div className="trauma-custom-grid">{fields.map(field => <label key={field.id}>{field.label}{field.required && <span> *</span>}{field.type === "textarea" ? <textarea name={`custom_${field.id}`} required={field.required} maxLength={10000} rows={4} defaultValue={defaults?.[field.id] || ""} /> : field.type === "select" ? <select name={`custom_${field.id}`} required={field.required} defaultValue={defaults?.[field.id] || ""}><option value="">Selecione</option>{field.options.map(option => <option key={option}>{option}</option>)}</select> : <input name={`custom_${field.id}`} type={field.type} required={field.required} maxLength={field.type === "text" ? 1000 : undefined} step={field.type === "number" ? "any" : undefined} defaultValue={defaults?.[field.id] || ""} />}</label>)}</div></fieldset>;
}

export function OrthopedicAssessmentForm({ entries, onSave, busy, archived, patientId, customFields }: { entries: OrthoEntry[]; onSave: Save; busy: boolean; archived: boolean; patientId: string; customFields: ClinicalFormField[] }) {
  const latest = entries[0], [joint, setJoint] = useState<"Joelho" | "Quadril">(latest?.data.joint || "Joelho");
  const fields = joint === "Joelho" ? kneeMeasurements : hipMeasurements;
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); await onSave("orthopedic_assessment", { date: value(data, "date"), joint, diagnosis: value(data, "diagnosis"), doctor: value(data, "doctor"), measurements: collect(data, fields), ikdcScore: value(data, "ikdcScore"), aclRsiScore: value(data, "aclRsiScore"), notes: value(data, "notes"), customFields: collectCustom(data, customFields) }); }
  return <section className="panel record-panel record-editor trauma-editor"><div className="record-panel-heading"><div><p className="eyebrow">TRAUMATO E ORTOPEDIA</p><h2>Avaliação funcional</h2><p>Modelo digital baseado na ficha de avaliação de joelho e quadril.</p></div></div><form className="record-form" onSubmit={submit}><div className="record-form-row"><label>Data <span>*</span><input name="date" type="date" required defaultValue={latest?.data.date || today()} /></label><label>Região avaliada <span>*</span><select value={joint} onChange={event => setJoint(event.target.value as "Joelho" | "Quadril")}><option>Joelho</option><option>Quadril</option></select></label><label>Médico<input name="doctor" maxLength={160} defaultValue={latest?.data.doctor || ""} /></label></div><label>Diagnóstico <span>*</span><textarea name="diagnosis" required rows={2} maxLength={5000} defaultValue={latest?.data.diagnosis || ""} /></label><MeasurementGrid fields={fields} defaults={latest?.data.joint === joint ? latest.data.measurements : undefined} />{joint === "Joelho" && <div className="record-form-row"><label>IKDC (%)<input name="ikdcScore" inputMode="decimal" maxLength={20} defaultValue={latest?.data.ikdcScore || ""} /></label><label>ACL-RSI (%)<input name="aclRsiScore" inputMode="decimal" maxLength={20} defaultValue={latest?.data.aclRsiScore || ""} /></label></div>}<CustomFields fields={customFields} defaults={latest?.data.customFields} /><label>Observações<textarea name="notes" rows={4} maxLength={5000} defaultValue={latest?.data.notes || ""} /></label><div className="record-form-actions"><small>O sistema preserva cada avaliação no histórico.</small><button className="primary" disabled={busy || archived}>{busy ? "Salvando..." : "Salvar avaliação"}</button></div></form><History entries={entries} title="avaliações" patientId={patientId} /></section>;
}

export function StrengthAssessmentForm({ entries, onSave, busy, archived, professionalName, patientId, customFields }: { entries: StrengthEntry[]; onSave: Save; busy: boolean; archived: boolean; professionalName: string; patientId: string; customFields: ClinicalFormField[] }) {
  const latest = entries[0];
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); await onSave("strength_assessment", { date: value(data, "date"), diagnosis: value(data, "diagnosis"), doctor: value(data, "doctor"), measurements: collect(data, strengthMeasurements), dischargePercentage: value(data, "dischargePercentage"), responsibleProfessional: value(data, "responsibleProfessional"), testProfessional: value(data, "testProfessional"), notes: value(data, "notes"), customFields: collectCustom(data, customFields) }); }
  return <section className="panel record-panel record-editor trauma-editor"><div className="record-panel-heading"><div><p className="eyebrow">TRAUMATO E ORTOPEDIA</p><h2>Avaliação de força</h2><p>Comparação bilateral de força, mobilidade e desempenho funcional.</p></div></div><form className="record-form" onSubmit={submit}><div className="record-form-row"><label>Data <span>*</span><input name="date" type="date" required defaultValue={latest?.data.date || today()} /></label><label>Médico<input name="doctor" maxLength={160} defaultValue={latest?.data.doctor || ""} /></label><label>Percentual de alta<input name="dischargePercentage" maxLength={20} placeholder="Ex.: 94,3%" defaultValue={latest?.data.dischargePercentage || ""} /></label></div><label>Diagnóstico <span>*</span><textarea name="diagnosis" required rows={2} maxLength={5000} defaultValue={latest?.data.diagnosis || ""} /></label><MeasurementGrid fields={strengthMeasurements} defaults={latest?.data.measurements} /><div className="record-form-row"><label>Fisioterapeuta responsável<input name="responsibleProfessional" maxLength={160} defaultValue={latest?.data.responsibleProfessional || professionalName} /></label><label>Responsável pelos testes<input name="testProfessional" maxLength={160} defaultValue={latest?.data.testProfessional || ""} /></label></div><CustomFields fields={customFields} defaults={latest?.data.customFields} /><label>Observações<textarea name="notes" rows={4} maxLength={5000} defaultValue={latest?.data.notes || ""} /></label><div className="record-form-actions"><small>Os valores direito e esquerdo permitem acompanhar a simetria entre os membros.</small><button className="primary" disabled={busy || archived}>{busy ? "Salvando..." : "Salvar avaliação de força"}</button></div></form><History entries={entries} title="avaliações de força" patientId={patientId} /></section>;
}
