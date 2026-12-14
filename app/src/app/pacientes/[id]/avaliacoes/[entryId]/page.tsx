import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { PdfDocumentActions } from "../../../../../components/pdf-document-actions";
import { DocumentEndmark, DocumentLetterhead, DocumentProfessionalSignature } from "../../../../../components/printable-document";
import { canAccessClinical, getSession } from "../../../../../lib/platform";
import { readDb, type BilateralMeasurement } from "../../../../../lib/store";

const labels: Record<string, [string, string]> = {
  romFlexion: ["ADM — flexão", "graus"], romExtension: ["ADM — extensão (bloqueio)", "graus"],
  romExternalRotation: ["ADM — rotação externa", "graus"], romInternalRotation: ["ADM — rotação interna", "graus"],
  thighPerimetry: ["Perimetria da coxa", "cm"], perimetry: ["Perimetria", "cm"],
  extensionStrength: ["Força de extensão", "kgf"], flexionStrength: ["Força de flexão", "kgf"],
  gluteusMediusAbduction: ["Glúteo médio — abdução", "kgf"], gluteusMediusExternalRotation: ["Glúteo médio — rotação externa", "kgf"],
  singleHop: ["Single hop test", "cm"], tripleHop: ["Triple hop test", "cm"], crossoverHop: ["Crossover hop test", "cm"],
  lateralJump: ["Lateral jump hop test", "s"], timedHop6m: ["6 m timed hop test", "s"], figure8: ["Figure 8 test", "s"], uHop: ["U hop test", "s"],
};
const dateLabel = (value: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${value}T12:00:00Z`));
const lsi = ({ right, left }: BilateralMeasurement) => { const r = Number(right.replace(",", ".")), l = Number(left.replace(",", ".")); return Number.isFinite(r) && Number.isFinite(l) && Math.max(r, l) > 0 ? `${(Math.min(r, l) / Math.max(r, l) * 100).toFixed(1).replace(".", ",")}%` : "—"; };
const safeFilename = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();

export default async function TraumaAssessmentDocument({ params }: { params: Promise<{ id: string; entryId: string }> }) {
  const { id, entryId } = await params;
  const request = new Request("http://localhost", { headers: await headers() });
  const session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !canAccessClinical(session.user.role)) redirect("/login");
  const db = await readDb(session.space.id);
  const patient = db.patients.find(item => item.id === id);
  const entry = db.clinicalEntries.find(item => item.id === entryId && item.patientId === id && (item.kind === "orthopedic_assessment" || item.kind === "strength_assessment"));
  if (!patient || !entry || (entry.kind !== "orthopedic_assessment" && entry.kind !== "strength_assessment")) notFound();
  const data = entry.data;
  const strengthData = entry.kind === "strength_assessment" ? entry.data : null;
  const orthopedicData = entry.kind === "orthopedic_assessment" ? entry.data : null;
  const title = strengthData ? "Avaliação de força" : `Avaliação funcional — ${orthopedicData!.joint}`;
  const measurements = Object.entries(data.measurements).filter(([, item]) => item.right || item.left);
  const filename = `${safeFilename(title)}-${safeFilename(patient.name)}-${data.date}.pdf`;
  const customDefinitions = strengthData ? db.clinicalFormsConfig.strength : db.clinicalFormsConfig.orthopedic;
  const customValues = data.customFields || {};
  const customResults = customDefinitions.filter(field => customValues[field.id]);
  const professionalName = strengthData ? strengthData.responsibleProfessional : db.profile.displayName;
  const testProfessional = strengthData?.testProfessional || "";
  return <main className="clinical-report-page trauma-document-page"><div className="clinical-report-toolbar"><Link href={`/pacientes/${encodeURIComponent(id)}`}>← Voltar ao prontuário</Link><PdfDocumentActions targetId="trauma-assessment-document" filename={filename} /></div><article id="trauma-assessment-document" className="clinical-report-document printable-document trauma-assessment-document"><DocumentLetterhead branding={db.profile} type="Documento clínico · Traumato e Ortopedia" title={title} subtitle={dateLabel(data.date)} /><dl className="clinical-report-identification"><div><dt>Paciente</dt><dd>{patient.name}</dd></div><div><dt>Identificação no prontuário</dt><dd>{patient.id}</dd></div>{patient.birthDate && <div><dt>Data de nascimento</dt><dd>{dateLabel(patient.birthDate)}</dd></div>}<div><dt>Médico</dt><dd>{data.doctor || "Não informado"}</dd></div></dl><section><h2>Diagnóstico</h2><p>{data.diagnosis}</p></section><section className="trauma-document-results"><h2>Resultados comparativos</h2>{measurements.length ? <table><thead><tr><th>Medida ou teste</th><th>Direita</th><th>Esquerda</th><th>LSI</th></tr></thead><tbody>{measurements.map(([key, item]) => <tr key={key}><td>{labels[key]?.[0] || key}<small>{labels[key]?.[1] || ""}</small></td><td>{item.right || "—"}</td><td>{item.left || "—"}</td><td>{lsi(item)}</td></tr>)}</tbody></table> : <p>Nenhuma medição bilateral foi informada.</p>}</section>{orthopedicData && (orthopedicData.ikdcScore || orthopedicData.aclRsiScore) && <section><h2>Questionários e escores</h2><div className="trauma-document-scores">{orthopedicData.ikdcScore && <div><span>IKDC</span><strong>{orthopedicData.ikdcScore.includes("%") ? orthopedicData.ikdcScore : `${orthopedicData.ikdcScore}%`}</strong></div>}{orthopedicData.aclRsiScore && <div><span>ACL-RSI</span><strong>{orthopedicData.aclRsiScore.includes("%") ? orthopedicData.aclRsiScore : `${orthopedicData.aclRsiScore}%`}</strong></div>}</div></section>}{strengthData?.dischargePercentage && <section className="trauma-discharge-score"><h2>Indicador da avaliação</h2><p><span>Percentual de alta</span><strong>{strengthData.dischargePercentage.includes("%") ? strengthData.dischargePercentage : `${strengthData.dischargePercentage}%`}</strong></p></section>}{customResults.length > 0 && <section><h2>Informações complementares</h2><dl className="trauma-custom-results">{customResults.map(field => <div key={field.id}><dt>{field.label}</dt><dd>{customValues[field.id]}</dd></div>)}</dl></section>}{data.notes && <section><h2>Observações</h2><p>{data.notes}</p></section>}<footer><DocumentProfessionalSignature profile={db.profile} name={professionalName || "Profissional responsável"} registration={db.profile.registration || "Registro profissional não informado"} />{testProfessional && <div className="clinical-report-signature"><span /><strong>{testProfessional}</strong><small>Responsável pelos testes</small></div>}<p>Registro criado no prontuário em {new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(entry.createdAt))}.</p></footer><DocumentEndmark label={title} /></article></main>;
}
