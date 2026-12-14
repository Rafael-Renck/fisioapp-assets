import { requireObject, validDate, type AnamnesisData, type BilateralMeasurement, type ClinicalReportData, type EvolutionData, type HomeAssessmentData, type HomeEvolutionData, type OrthopedicAssessmentData, type StrengthAssessmentData, type TreatmentPlanData } from "./store";

function field(input: Record<string, unknown>, key: string, label: string, max = 5000) {
  const value = input[key];
  if (typeof value !== "string") throw new Error(`${label} inválido.`);
  const text = value.trim();
  if (text.length > max) throw new Error(`${label} excede ${max} caracteres.`);
  return text;
}

export function parseAnamnesis(value: unknown): AnamnesisData {
  const input = requireObject(value);
  const data = {
    chiefComplaint: field(input, "chiefComplaint", "Queixa principal"),
    currentHistory: field(input, "currentHistory", "História atual"),
    pastHistory: field(input, "pastHistory", "História pregressa"),
    medications: field(input, "medications", "Medicamentos"),
    physicalExam: field(input, "physicalExam", "Exame físico"),
    goals: field(input, "goals", "Objetivos"),
    proposedTreatment: field(input, "proposedTreatment", "Plano proposto"),
    bodyRegions: field(input, "bodyRegions", "Partes do corpo"),
  };
  if (!data.chiefComplaint) throw new Error("Informe a queixa principal.");
  return data;
}

export function parseEvolution(value: unknown): EvolutionData {
  const input = requireObject(value);
  const date = field(input, "date", "Data", 10);
  const description = field(input, "description", "Evolução", 10000);
  if (!validDate(date) || !description) throw new Error("Informe uma data válida e a descrição da evolução.");
  return { date, description };
}

export function parseHomeAssessment(value: unknown): HomeAssessmentData {
  const input = requireObject(value), date = field(input, "date", "Data", 10), reason = field(input, "reason", "Motivo do atendimento");
  const fallRisk = String(input.fallRisk || "Não avaliado") as HomeAssessmentData["fallRisk"];
  if (!validDate(date) || !reason) throw new Error("Informe a data e o motivo do atendimento domiciliar.");
  if (!["Não avaliado", "Baixo", "Moderado", "Alto"].includes(fallRisk)) throw new Error("Classificação de risco de queda inválida.");
  return {
    date, reason, fallRisk,
    vitalSigns: field(input, "vitalSigns", "Sinais vitais"), pain: field(input, "pain", "Dor"),
    mobility: field(input, "mobility", "Mobilidade"), transfers: field(input, "transfers", "Transferências"),
    gait: field(input, "gait", "Marcha"), strengthMobility: field(input, "strengthMobility", "Força e amplitude"),
    dailyActivities: field(input, "dailyActivities", "Atividades de vida diária"), assistiveDevices: field(input, "assistiveDevices", "Dispositivos auxiliares"),
    environment: field(input, "environment", "Avaliação do ambiente"), caregiverGuidance: field(input, "caregiverGuidance", "Orientações ao cuidador"),
    goals: field(input, "goals", "Objetivos"), treatmentPlan: field(input, "treatmentPlan", "Plano terapêutico"), notes: field(input, "notes", "Observações"),
  };
}

export function parseHomeEvolution(value: unknown): HomeEvolutionData {
  const input = requireObject(value), date = field(input, "date", "Data", 10);
  const interventions = field(input, "interventions", "Condutas realizadas", 10000), response = field(input, "response", "Resposta ao atendimento", 10000);
  if (!validDate(date) || !interventions || !response) throw new Error("Informe a data, as condutas e a resposta ao atendimento.");
  return {
    date, interventions, response,
    preVitals: field(input, "preVitals", "Sinais vitais iniciais"), postVitals: field(input, "postVitals", "Sinais vitais finais"),
    generalCondition: field(input, "generalCondition", "Estado geral"), mobility: field(input, "mobility", "Mobilidade"),
    caregiverGuidance: field(input, "caregiverGuidance", "Orientações"), incidents: field(input, "incidents", "Intercorrências"),
    nextPlan: field(input, "nextPlan", "Próxima conduta"),
  };
}

export function parsePlan(value: unknown): TreatmentPlanData {
  const input = requireObject(value);
  const diagnosis = field(input, "diagnosis", "Diagnóstico");
  const startDate = field(input, "startDate", "Data de início", 10);
  const reviewDate = field(input, "reviewDate", "Data de reavaliação", 10);
  const status = input.status;
  if (!diagnosis || !validDate(startDate) || (reviewDate && !validDate(reviewDate)) || !["Ativo", "Pausado", "Concluído"].includes(String(status))) throw new Error("Revise o diagnóstico, as datas e o estado do plano.");
  if (!Array.isArray(input.goals) || input.goals.length > 30 || !input.goals.every(item => typeof item === "string" && item.trim().length <= 500)) throw new Error("Metas inválidas.");
  if (!Array.isArray(input.interventions) || input.interventions.length > 30) throw new Error("Intervenções inválidas.");
  const interventions = input.interventions.map(value => {
    const item = requireObject(value);
    const description = field(item, "description", "Descrição da intervenção", 500);
    const frequency = field(item, "frequency", "Frequência", 120);
    const dosage = field(item, "dosage", "Séries e repetições", 120);
    if (!description) throw new Error("Descreva cada intervenção.");
    return { description, frequency, dosage };
  });
  return { diagnosis, startDate, reviewDate, status: status as TreatmentPlanData["status"], goals: input.goals.map(item => String(item).trim()).filter(Boolean), interventions };
}

export function parseClinicalReport(value: unknown): ClinicalReportData {
  const input = requireObject(value);
  const data = {
    title: field(input, "title", "Título", 160),
    date: field(input, "date", "Data do laudo", 10),
    purpose: field(input, "purpose", "Finalidade", 3000),
    assessment: field(input, "assessment", "Avaliação", 10000),
    findings: field(input, "findings", "Achados clínicos", 10000),
    conclusion: field(input, "conclusion", "Conclusão", 10000),
    recommendations: field(input, "recommendations", "Orientações", 10000),
    professionalName: field(input, "professionalName", "Nome do profissional", 160),
    professionalRegistration: field(input, "professionalRegistration", "Registro profissional", 80),
  };
  if (!data.title || !validDate(data.date) || !data.assessment || !data.conclusion || !data.professionalName || !data.professionalRegistration) throw new Error("Informe título, data, avaliação, conclusão, nome e registro profissional.");
  return data;
}

function measurements(value: unknown): Record<string, BilateralMeasurement> {
  const input = requireObject(value), result: Record<string, BilateralMeasurement> = {};
  if (Object.keys(input).length > 30) throw new Error("Há medições demais nesta avaliação.");
  for (const [key, raw] of Object.entries(input)) {
    if (!/^[a-zA-Z0-9_]+$/.test(key)) throw new Error("Medição inválida.");
    const item = requireObject(raw);
    result[key] = { right: field(item, "right", "Valor direito", 30), left: field(item, "left", "Valor esquerdo", 30) };
  }
  return result;
}
function customFields(value: unknown): Record<string, string> {
  if (value == null) return {};
  const input = requireObject(value), result: Record<string, string> = {};
  if (Object.keys(input).length > 50) throw new Error("Há campos personalizados demais.");
  for (const [key, raw] of Object.entries(input)) {
    if (!/^[a-f0-9-]{1,80}$/.test(key) || typeof raw !== "string" || raw.length > 10000) throw new Error("Campo personalizado inválido.");
    result[key] = raw.trim();
  }
  return result;
}

export function parseOrthopedicAssessment(value: unknown): OrthopedicAssessmentData {
  const input = requireObject(value), date = field(input, "date", "Data", 10), joint = String(input.joint || "");
  if (!validDate(date) || !["Joelho", "Quadril"].includes(joint)) throw new Error("Revise a data e a articulação avaliada.");
  const diagnosis = field(input, "diagnosis", "Diagnóstico");
  if (!diagnosis) throw new Error("Informe o diagnóstico.");
  return { date, joint: joint as OrthopedicAssessmentData["joint"], diagnosis, doctor: field(input, "doctor", "Médico", 160), measurements: measurements(input.measurements), ikdcScore: field(input, "ikdcScore", "IKDC", 20), aclRsiScore: field(input, "aclRsiScore", "ACL-RSI", 20), notes: field(input, "notes", "Observações"), customFields: customFields(input.customFields) };
}

export function parseStrengthAssessment(value: unknown): StrengthAssessmentData {
  const input = requireObject(value), date = field(input, "date", "Data", 10), diagnosis = field(input, "diagnosis", "Diagnóstico");
  if (!validDate(date) || !diagnosis) throw new Error("Informe a data e o diagnóstico.");
  return { date, diagnosis, doctor: field(input, "doctor", "Médico", 160), measurements: measurements(input.measurements), dischargePercentage: field(input, "dischargePercentage", "Percentual de alta", 20), responsibleProfessional: field(input, "responsibleProfessional", "Fisioterapeuta responsável", 160), testProfessional: field(input, "testProfessional", "Responsável pelos testes", 160), notes: field(input, "notes", "Observações"), customFields: customFields(input.customFields) };
}
