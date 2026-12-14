import path from "node:path";
import type { ProfessionalMedia } from "./professional-media";
import { ensureDailyBackup, readDocument, writeDocument } from "./persistence";

export type Patient = {
  id: string; name: string; phone: string; email: string;
  birthDate?: string; insurance?: string; notes?: string;
  pregnant?: boolean; dueDate?: string; babyName?: string; careType?: string;
  clinicalArea?: "pelvic" | "trauma_orthopedics";
  source?: string; referringDoctor?: string; status?: string;
  homeAddress?: string; homeAddressReference?: string; homeAccessNotes?: string;
  caregiverName?: string; caregiverPhone?: string;
  authorizationGuide?: string; authorizationGuideName?: string; selfRegisteredAt?: string; consentAt?: string;
  portalAccessActive?: boolean; dischargedAt?: string; createdAt?: string; updatedAt?: string;
};
export function patientIsActive(patient: Patient) { return patient.status !== "Arquivado" && patient.status !== "Alta"; }
export const statuses = ["Agendado", "Confirmado", "Realizado", "Cancelado pelo Paciente", "Cancelado pela Fisio", "Não Compareceu"] as const;
export type Status = typeof statuses[number];
export type PaymentReview = { status: "Conferido" | "Divergente"; amountCents: number | null; reviewedAt: string; reviewedBy: string };
export type Session = { id: string; patientId: string; date: string; time: string; duration: number; notes: string; status: Status; recurrenceId?: string; locationId?: string; serviceId?: string; insurance?: string; authorizationCode?: string; modality?: "clinic" | "home" | "online"; visitAddress?: string; travelFeeCents?: number; paymentReview?: PaymentReview };
export type PilatesStudent = { id: string; patientId: string; active: boolean; planId?: string; classIds: string[]; startedAt: string; notes: string };
export type PilatesClassSlot = { weekday: number; startTime: string };
export type PilatesClass = { id: string; name: string; professionalId?: string; roomId?: string; weekday: number; startTime: string; slots: PilatesClassSlot[]; duration: number; capacity: number; active: boolean };
export type PilatesAttendance = { id: string; classId: string; studentId: string; date: string; status: "presente" | "falta" | "reposicao" | "cancelada"; notes: string };
export type PilatesPlan = { id: string; name: string; sessionsPerWeek: number; monthlyAmountCents: number; active: boolean; createdAt: string };
export type PilatesEvolution = { id: string; studentId: string; date: string; level: string; mobility: string; strength: string; pain: string; exercises: string; response: string; nextProgression: string; notes: string; createdAt: string };
export type PilatesEquipment = { id: string; name: string; category: string; quantity: number; roomId?: string; active: boolean; notes: string };
export function isInsuranceSession(session: Pick<Session, "insurance">) { return !!session.insurance && session.insurance.trim().toLocaleLowerCase("pt-BR") !== "particular"; }
export type Block = { id: string; date: string; start: string; end: string; reason: string };
export type DayConfig = { active: boolean; start: string; end: string };
export type Config = { days: DayConfig[]; duration: number; capacity: number };
export type Location = { id: string; name: string; address: string; active: boolean };
export type Service = { id: string; name: string; duration: number; active: boolean };
export type DoulaProfessionalDefaults = {
  doulaName: string; doulaCpf: string; doulaRg: string; doulaAddress: string; doulaPhone: string; doulaEmail: string;
  backupName: string; backupPhone: string; city: string;
};
export type DoulaFinancialDefaults = {
  amountCents: number;
  paymentAllocations: { method: string; amountCents: number }[];
  depositAmountCents: number;
  depositMethod: string;
  services: { description: string; amountCents: number | null }[];
};
export type MarketingProfile = { specialties: string; audience: string; tone: string; goals: string; differentiators: string; city: string };
export type PublicProfessionalProfile = {
  enabled: boolean; slug: string; headline: string; bio: string; education: string; whatsapp: string; instagram: string;
  serviceIds: string[]; locationIds: string[]; profilePhoto: string; galleryImages: string[];
  media?: ProfessionalMedia; specialty?: string; city?: string; offersHomeCare?: boolean;
  palette: "natural" | "terracotta" | "lavender" | "ocean"; allowIndexing: boolean;
};
export type AppointmentRequest = { id: string; name: string; phone: string; email: string; serviceId: string; locationId: string; preferredPeriod: string; requestedSlot?: { date: string; time: string }; message: string; status: "new" | "contacted" | "scheduled" | "archived"; createdAt: string };
export type Profile = { displayName: string; registration: string; phone: string; email: string; cbo?: string; pixKey?: string; signatureImage?: string; documentLogo?: string; documentAccent?: string; doulaDefaults?: DoulaProfessionalDefaults; doulaFinancialDefaults?: DoulaFinancialDefaults; marketingProfile?: MarketingProfile };
export type FiscalConfig = { taxpayerType: "individual" | "company"; legalName: string; taxId: string; municipalRegistration: string; municipality: string; serviceCode: string; taxRegime: string };
export type FiscalDocument = { id: string; kind: "internal_receipt" | "receita_saude" | "nfse"; status: "draft" | "issued" | "canceled"; testMode: true; patientId: string; patientName: string; patientTaxId: string; sourceType: "session" | "doula_deposit" | "doula_installment" | "manual"; sourceId: string; description: string; amountCents: number; issueDate: string; externalNumber: string; createdAt: string };
export type FinanceRecurrence = { frequency: "weekly" | "monthly" | "yearly"; totalOccurrences?: number; nextDueDate: string; active: boolean };
export type FinanceAccount = { id: string; name: string; type: "bank" | "cash" | "professional"; openingBalanceCents: number; active: boolean; createdAt: string };
export type FinanceEntry = { id: string; type: "receivable" | "payable"; description: string; category: string; costCenter?: string; amountCents: number; dueDate: string; paidAt?: string; status: "pending" | "paid" | "canceled"; patientId?: string; professionalId?: string; serviceId?: string; insurance?: string; paymentMethod?: "pix" | "cash" | "credit" | "debit" | "bank_transfer" | "other"; accountId?: string; grossAmountCents?: number; discountCents?: number; notes?: string; recurrence?: FinanceRecurrence; recurrenceId?: string; createdAt: string };
export type TissOperator = { id: string; name: string; registrationAns: string; cnpj: string; providerCode: string; portalUrl: string; endpointUrl: string; username: string; certificateName: string; certificateExpiresAt: string; communicationVersion: "04.03.00" | "04.02.00" | "04.01.00"; active: boolean; notes: string; createdAt: string };
export type TissProvider = { providerType: "individual" | "company"; legalName: string; tradeName: string; taxId: string; cnes: string; stateRegistration: string; municipalRegistration: string; address: string; number: string; complement: string; neighborhood: string; city: string; state: string; zipCode: string; phone: string; email: string; updatedAt: string };
export type TissGuide = { id: string; guideType: "SP" | "SADT"; operatorId: string; patientId: string; patientName: string; beneficiaryCard: string; serviceDate: string; procedureCode: string; procedureDescription: string; quantity: number; unitAmountCents: number; totalAmountCents: number; professionalId?: string; professionalName: string; professionalCouncil: string; professionalNumber: string; professionalUf: string; cbo: string; authorizationCode: string; status: "draft" | "validated" | "batched"; pending: string[]; createdAt: string };
export type TissBatch = { id: string; operatorId: string; competence: string; guideIds: string[]; totalGuides: number; totalAmountCents: number; status: "draft" | "validated" | "xml_ready" | "sent"; pending: string[]; createdAt: string };
export type TissSecurity = { certificateName: string; certificateType: "A1" | "A2" | "A3" | "A4" | ""; expiresAt: string; subject: string; serialNumber: string; xadesProfile: "enveloped"; signingTime: boolean; chainValidation: boolean; revocationValidation: boolean; environment: "test" | "production"; updatedAt: string };
export type TussProcedure = { codeType: "tuss" | "proprietary"; id: string; code: string; description: string; category: string; cbo: string; unitAmountCents: number; active: boolean; notes: string; createdAt: string };
export type AnamnesisData = { chiefComplaint: string; currentHistory: string; pastHistory: string; medications: string; physicalExam: string; goals: string; proposedTreatment: string; bodyRegions: string };
export type EvolutionData = { date: string; description: string };
export type HomeAssessmentData = {
  date: string; reason: string; vitalSigns: string; pain: string; mobility: string; transfers: string; gait: string;
  strengthMobility: string; fallRisk: "Não avaliado" | "Baixo" | "Moderado" | "Alto"; dailyActivities: string;
  assistiveDevices: string; environment: string; caregiverGuidance: string; goals: string; treatmentPlan: string; notes: string;
};
export type HomeEvolutionData = {
  date: string; preVitals: string; postVitals: string; generalCondition: string; interventions: string; response: string;
  mobility: string; caregiverGuidance: string; incidents: string; nextPlan: string;
};
export type TreatmentPlanData = { diagnosis: string; startDate: string; reviewDate: string; status: "Ativo" | "Pausado" | "Concluído"; goals: string[]; interventions: { description: string; frequency: string; dosage: string }[] };
export type ClinicalReportData = { title: string; date: string; purpose: string; assessment: string; findings: string; conclusion: string; recommendations: string; professionalName: string; professionalRegistration: string };
export type ClinicalFormField = { id: string; label: string; type: "text" | "textarea" | "number" | "date" | "select"; required: boolean; options: string[] };
export type ClinicalFormsConfig = { orthopedic: ClinicalFormField[]; strength: ClinicalFormField[] };
export type BilateralMeasurement = { right: string; left: string };
export type OrthopedicAssessmentData = {
  date: string; joint: "Joelho" | "Quadril"; diagnosis: string; doctor: string;
  measurements: Record<string, BilateralMeasurement>; ikdcScore: string; aclRsiScore: string; notes: string; customFields?: Record<string, string>;
};
export type StrengthAssessmentData = {
  date: string; diagnosis: string; doctor: string; measurements: Record<string, BilateralMeasurement>;
  dischargePercentage: string; responsibleProfessional: string; testProfessional: string; notes: string; customFields?: Record<string, string>;
};
export type ClinicalEntry =
  | { id: string; patientId: string; kind: "anamnesis"; createdAt: string; authorId: string; data: AnamnesisData }
  | { id: string; patientId: string; kind: "evolution"; createdAt: string; authorId: string; data: EvolutionData }
  | { id: string; patientId: string; kind: "plan"; createdAt: string; authorId: string; data: TreatmentPlanData }
  | { id: string; patientId: string; kind: "report"; createdAt: string; authorId: string; data: ClinicalReportData }
  | { id: string; patientId: string; kind: "orthopedic_assessment"; createdAt: string; authorId: string; data: OrthopedicAssessmentData }
  | { id: string; patientId: string; kind: "strength_assessment"; createdAt: string; authorId: string; data: StrengthAssessmentData }
  | { id: string; patientId: string; kind: "home_assessment"; createdAt: string; authorId: string; data: HomeAssessmentData }
  | { id: string; patientId: string; kind: "home_evolution"; createdAt: string; authorId: string; data: HomeEvolutionData };
export type DoulaInstallment = { id: string; dueDate: string; amountCents: number; paidAt: string | null };
export type DoulaService = { description: string; amountCents: number | null };
export type DoulaPaymentAllocation = { method: string; amountCents: number };
export type DoulaDeposit = { amountCents: number; method: string; dueDate?: string; paidAt: string | null };
export type DoulaContract = { id: string; patientId: string; title: string; amountCents: number; createdAt: string; installments: DoulaInstallment[]; services?: DoulaService[]; paymentAllocations?: DoulaPaymentAllocation[]; deposit?: DoulaDeposit; details?: {
  clientName: string; clientCpf: string; clientRg: string; clientAddress: string; clientPhone: string; clientEmail: string;
  doulaName: string; doulaCpf: string; doulaRg: string; doulaAddress: string; doulaPhone: string; doulaEmail: string;
  backupName: string; backupPhone: string; city: string; contractDate: string; paymentMethod: string; pixKey?: string; signatureImage?: string;
} };
export type ContractionMonitoring = { id: string; patientId: string; startedAt: string; endedAt: string | null };
export type Contraction = { id: string; monitoringId: string; startedAt: string; endedAt: string | null; intensity: "Leve" | "Moderada" | "Forte" | null; notes: string };
export type Database = { patients: Patient[]; sessions: Session[]; blocks: Block[]; config: Config; profile: Profile; publicProfile: PublicProfessionalProfile; appointmentRequests: AppointmentRequest[]; locations: Location[]; services: Service[]; insurances: string[]; insuranceSessionValues: Record<string, number>; clinicalFormsConfig: ClinicalFormsConfig; clinicalEntries: ClinicalEntry[]; pilatesStudents: PilatesStudent[]; pilatesClasses: PilatesClass[]; pilatesAttendance: PilatesAttendance[]; pilatesPlans: PilatesPlan[]; pilatesEvolution?: PilatesEvolution[]; doulaContracts: DoulaContract[]; contractionMonitorings: ContractionMonitoring[]; contractions: Contraction[]; fiscalConfig: FiscalConfig; fiscalDocuments: FiscalDocument[]; financeEntries: FinanceEntry[]; financeAccounts: FinanceAccount[]; tissOperators: TissOperator[]; tissProvider: TissProvider; tissGuides: TissGuide[]; tissBatches: TissBatch[]; tissSecurity: TissSecurity; tussProcedures: TussProcedure[] };

const dataDir = process.env.FISIOAPP_DATA_DIR || path.join(process.cwd(), ".data");
function fileFor(spaceId: string) {
  if (spaceId === "legacy") return path.join(dataDir, "fisioapp.json");
  if (!/^[a-f0-9]{32}$/.test(spaceId)) throw new Error("Espaço inválido.");
  return path.join(dataDir, "spaces", `${spaceId}.json`);
}
const defaults = (): Database => ({ patients: [], sessions: [], blocks: [], config: { days: Array.from({ length: 7 }, (_, day) => ({ active: day >= 2 && day <= 5, start: "07:00", end: "17:00" })), duration: 60, capacity: 5 }, profile: { displayName: "", registration: "", phone: "", email: "", cbo: "" }, publicProfile: { enabled: false, slug: "", headline: "", bio: "", education: "", whatsapp: "", instagram: "", serviceIds: [], locationIds: [], profilePhoto: "", galleryImages: [], palette: "natural", allowIndexing: false }, appointmentRequests: [], locations: [], services: [], insurances: ["Particular"], insuranceSessionValues: {}, clinicalFormsConfig: { orthopedic: [], strength: [] }, clinicalEntries: [], pilatesStudents: [], pilatesClasses: [], pilatesAttendance: [], pilatesPlans: [], doulaContracts: [], contractionMonitorings: [], contractions: [], fiscalConfig: { taxpayerType: "individual", legalName: "", taxId: "", municipalRegistration: "", municipality: "", serviceCode: "", taxRegime: "" }, fiscalDocuments: [], financeEntries: [], financeAccounts: [], tissOperators: [], tissProvider: { providerType: "company", legalName: "", tradeName: "", taxId: "", cnes: "", stateRegistration: "", municipalRegistration: "", address: "", number: "", complement: "", neighborhood: "", city: "", state: "", zipCode: "", phone: "", email: "", updatedAt: "" }, tissGuides: [], tissBatches: [], tussProcedures: [], tissSecurity: { certificateName: "", certificateType: "", expiresAt: "", subject: "", serialNumber: "", xadesProfile: "enveloped", signingTime: true, chainValidation: true, revocationValidation: true, environment: "test", updatedAt: "" } });
let queue: Promise<unknown> = Promise.resolve();

export async function readDb(spaceId: string): Promise<Database> {
  const base = defaults(), saved = (await readDocument<Database>(`space:${spaceId}`, fileFor(spaceId), defaults)).value;
  return { ...base, ...saved, publicProfile: { ...base.publicProfile, ...(saved.publicProfile || {}) } };
}

export function updateDb<T>(spaceId: string, change: (db: Database) => T | Promise<T>): Promise<T> {
  const task = queue.then(async () => {
    const file = fileFor(spaceId);
    for (let attempt = 0; attempt < 5; attempt++) {
      const current = await readDocument<Database>(`space:${spaceId}`, file, defaults);
      const base = defaults();
      const db = { ...base, ...current.value, publicProfile: { ...base.publicProfile, ...(current.value.publicProfile || {}) } };
      const result = await change(db);
      if (await writeDocument(`space:${spaceId}`, current.version, db)) {
        await ensureDailyBackup().catch(error => console.error("Falha no backup diário:", error));
        return result;
      }
    }
    throw new Error("Os dados foram alterados simultaneamente. Tente novamente.");
  });
  queue = task.catch(() => undefined);
  return task;
}

export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
export function minutes(value: unknown): number {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return -1;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}
export function dayOf(date: string) { return new Date(`${date}T12:00:00Z`).getUTCDay(); }
export function addDays(date: string, days: number) { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }
export function active(session: Session) { return !session.status.startsWith("Cancelado") && session.status !== "Não Compareceu"; }
export function checkSession(db: Database, session: Session, excludeId?: string): string | null {
  if (!db.patients.some(p => p.id === session.patientId && patientIsActive(p))) return "Selecione um paciente ativo.";
  if (session.locationId && !db.locations.some(location => location.id === session.locationId && location.active)) return "Local de atendimento inválido.";
  if (session.serviceId && !db.services.some(service => service.id === session.serviceId && service.active)) return "Tipo de atendimento inválido.";
  if (!validDate(session.date) || minutes(session.time) < 0) return "Data ou horário inválido.";
  return agendaConflict(db, session, excludeId);
}

export function agendaConflict(db: Pick<Database, "config" | "blocks" | "sessions">, session: Pick<Session, "date" | "time" | "duration"> & { patientId?: string }, excludeId?: string): string | null {
  const start = minutes(session.time), end = start + session.duration;
  const day = db.config.days[dayOf(session.date)];
  if (!day?.active || start < minutes(day.start) || end > minutes(day.end)) return "Horário fora do expediente.";
  if (db.blocks.some(b => b.date === session.date && start < minutes(b.end) && end > minutes(b.start))) return "Horário bloqueado.";
  const overlapping = db.sessions.filter(s => s.id !== excludeId && active(s) && s.date === session.date && start < minutes(s.time) + s.duration && end > minutes(s.time));
  if (session.patientId && overlapping.some(s => s.patientId === session.patientId)) return "Paciente já possui atendimento nesse período.";
  if (overlapping.length >= db.config.capacity) return "Capacidade do horário esgotada.";
  return null;
}

export function errorResponse(error: unknown) { return Response.json({ error: error instanceof Error ? error.message : "Erro inesperado." }, { status: 400 }); }
export function requireObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Dados inválidos.");
  return value as Record<string, unknown>;
}
