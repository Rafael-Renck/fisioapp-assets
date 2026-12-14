import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { PdfDocumentActions } from "../../../../../components/pdf-document-actions";
import { DocumentEndmark, DocumentLetterhead, DocumentProfessionalSignature } from "../../../../../components/printable-document";
import { canAccessClinical, getSession } from "../../../../../lib/platform";
import { readDb, type HomeAssessmentData, type HomeEvolutionData } from "../../../../../lib/store";

const dateLabel = (value: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${value}T12:00:00Z`));
const safeFilename = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();

function Sections({ items }: { items: Array<[string, string | undefined]> }) {
  return <>{items.filter(([, value]) => Boolean(value)).map(([title, value]) => <section key={title}><h2>{title}</h2><p>{value}</p></section>)}</>;
}

function Assessment({ data }: { data: HomeAssessmentData }) {
  return <><dl className="clinical-report-identification home-document-summary"><div><dt>Risco de queda</dt><dd>{data.fallRisk}</dd></div><div><dt>Sinais vitais</dt><dd>{data.vitalSigns || "Não informados"}</dd></div><div><dt>Dor</dt><dd>{data.pain || "Não informada"}</dd></div></dl><Sections items={[["Motivo do atendimento", data.reason], ["Mobilidade", data.mobility], ["Transferências", data.transfers], ["Marcha", data.gait], ["Força e amplitude de movimento", data.strengthMobility], ["Atividades de vida diária", data.dailyActivities], ["Dispositivos auxiliares", data.assistiveDevices], ["Avaliação do ambiente", data.environment], ["Orientações ao cuidador ou responsável", data.caregiverGuidance], ["Objetivos terapêuticos", data.goals], ["Plano terapêutico", data.treatmentPlan], ["Observações", data.notes]]} /></>;
}

function Evolution({ data }: { data: HomeEvolutionData }) {
  return <>{(data.preVitals || data.postVitals) && <dl className="clinical-report-identification home-document-summary"><div><dt>Sinais vitais iniciais</dt><dd>{data.preVitals || "Não informados"}</dd></div><div><dt>Sinais vitais finais</dt><dd>{data.postVitals || "Não informados"}</dd></div></dl>}<Sections items={[["Estado geral", data.generalCondition], ["Condutas realizadas", data.interventions], ["Resposta ao atendimento", data.response], ["Mobilidade e funcionalidade", data.mobility], ["Orientações ao paciente ou cuidador", data.caregiverGuidance], ["Intercorrências", data.incidents], ["Próxima conduta", data.nextPlan]]} /></>;
}

export default async function HomeCareDocument({ params }: { params: Promise<{ id: string; entryId: string }> }) {
  const { id, entryId } = await params;
  const request = new Request("http://localhost", { headers: await headers() });
  const session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !canAccessClinical(session.user.role)) redirect("/login");
  const db = await readDb(session.space.id);
  const patient = db.patients.find(item => item.id === id);
  const entry = db.clinicalEntries.find(item => item.id === entryId && item.patientId === id && (item.kind === "home_assessment" || item.kind === "home_evolution"));
  if (!patient || !entry || (entry.kind !== "home_assessment" && entry.kind !== "home_evolution")) notFound();
  const assessment = entry.kind === "home_assessment";
  const title = assessment ? "Avaliação fisioterapêutica domiciliar" : "Evolução fisioterapêutica domiciliar";
  const filename = `${safeFilename(title)}-${safeFilename(patient.name)}-${entry.data.date}.pdf`;
  return <main className="clinical-report-page home-care-document-page"><div className="clinical-report-toolbar"><Link href={`/pacientes/${encodeURIComponent(id)}?aba=${assessment ? "avaliacao-domiciliar" : "evolucao-domiciliar"}`}>← Voltar ao prontuário</Link><PdfDocumentActions targetId="home-care-document" filename={filename} /></div><article id="home-care-document" className="clinical-report-document printable-document home-care-document"><DocumentLetterhead branding={db.profile} type="Documento clínico · Atendimento domiciliar" title={title} subtitle={dateLabel(entry.data.date)} /><dl className="clinical-report-identification"><div><dt>Paciente</dt><dd>{patient.name}</dd></div><div><dt>Identificação no prontuário</dt><dd>{patient.id}</dd></div>{patient.birthDate && <div><dt>Data de nascimento</dt><dd>{dateLabel(patient.birthDate)}</dd></div>}{patient.homeAddress && <div><dt>Endereço do atendimento</dt><dd>{patient.homeAddress}</dd></div>}</dl>{assessment ? <Assessment data={entry.data} /> : <Evolution data={entry.data} />}<footer><DocumentProfessionalSignature profile={db.profile} name={db.profile.displayName || session.user.name || "Profissional responsável"} registration={db.profile.registration || "Registro profissional não informado"} /><p>Registro criado no prontuário em {new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date(entry.createdAt))}.</p></footer><DocumentEndmark label={title} /></article></main>;
}
