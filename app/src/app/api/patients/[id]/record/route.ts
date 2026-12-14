import { randomUUID } from "node:crypto";
import { parseAnamnesis, parseClinicalReport, parseEvolution, parseHomeAssessment, parseHomeEvolution, parseOrthopedicAssessment, parsePlan, parseStrengthAssessment } from "../../../../../lib/clinical";
import { canAccessClinical, getSession, noStore } from "../../../../../lib/platform";
import { readDb, updateDb, type ClinicalEntry } from "../../../../../lib/store";
import { normalizeClinicModules } from "../../../../../lib/modules";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const denied = () => noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
const missing = () => noStore(Response.json({ error: "Paciente não encontrado." }, { status: 404 }));

export async function GET(request: Request, context: Context) {
  const session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !canAccessClinical(session.user.role)) return denied();
  const { id } = await context.params;
  const db = await readDb(session.space.id);
  const patient = db.patients.find(item => item.id === id);
  if (!patient) return missing();
  const entries = db.clinicalEntries.filter(item => item.patientId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const appointments = db.sessions.filter(item => item.patientId === id).sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  return noStore(Response.json({ patient, entries, appointments, locations: db.locations, services: db.services, profile: db.profile, currentUserName: session.user.name || "", clinicalRecordMode: session.space.clinicalRecordMode || "pelvic", clinicalFormsConfig: db.clinicalFormsConfig, homeCareEnabled: normalizeClinicModules(session.space.modules).includes("home_care") }));
}

export async function POST(request: Request, context: Context) {
  const session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !canAccessClinical(session.user.role)) return denied();
  const { id } = await context.params;
  try {
    const body = await request.json();
    const kind = body?.kind;
    if (!["anamnesis", "evolution", "plan", "report", "orthopedic_assessment", "strength_assessment", "home_assessment", "home_evolution"].includes(kind)) throw new Error("Tipo de registro inválido.");
    const data = kind === "anamnesis" ? parseAnamnesis(body.data) : kind === "evolution" ? parseEvolution(body.data) : kind === "plan" ? parsePlan(body.data) : kind === "report" ? parseClinicalReport(body.data) : kind === "orthopedic_assessment" ? parseOrthopedicAssessment(body.data) : kind === "strength_assessment" ? parseStrengthAssessment(body.data) : kind === "home_assessment" ? parseHomeAssessment(body.data) : parseHomeEvolution(body.data);
    const entry = await updateDb(session.space.id, db => {
      const patient = db.patients.find(item => item.id === id);
      if (!patient) throw new Error("Paciente não encontrado.");
      if ((patient.status === "Arquivado" || patient.status === "Alta")) throw new Error("Reative o paciente antes de registrar novas informações.");
      if ((kind === "orthopedic_assessment" || kind === "strength_assessment") && (session.space?.clinicalRecordMode || "pelvic") === "pelvic") throw new Error("Ative o prontuário de Traumato e Ortopedia nas configurações do consultório.");
      if ((kind === "home_assessment" || kind === "home_evolution") && !normalizeClinicModules(session.space?.modules).includes("home_care")) throw new Error("Ative o módulo de atendimento domiciliar nas configurações do consultório.");
      if (kind === "orthopedic_assessment") {
        const values = "customFields" in data ? data.customFields || {} : {};
        const missing = db.clinicalFormsConfig.orthopedic.find(field => field.required && !values[field.id]?.trim());
        if (missing) throw new Error(`Preencha o campo obrigatório “${missing.label}”.`);
      }
      if (kind === "strength_assessment") {
        const values = "customFields" in data ? data.customFields || {} : {};
        const missing = db.clinicalFormsConfig.strength.find(field => field.required && !values[field.id]?.trim());
        if (missing) throw new Error(`Preencha o campo obrigatório “${missing.label}”.`);
      }
      const base = { id: randomUUID(), patientId: id, createdAt: new Date().toISOString(), authorId: session.user.id };
      const item = { ...base, kind, data } as ClinicalEntry;
      db.clinicalEntries.push(item);
      return item;
    });
    return noStore(Response.json(entry, { status: 201 }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível salvar o registro.";
    return noStore(Response.json({ error: message }, { status: message === "Paciente não encontrado." ? 404 : 400 }));
  }
}
