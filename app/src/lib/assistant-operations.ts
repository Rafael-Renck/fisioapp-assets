import { addDays, checkSession, dayOf, minutes, readDb, updateDb, validDate, type Patient, type Session } from "./store";

export type AssistantDraft = Record<string, string | boolean>;
export type AssistantAction = "none" | "create_patient" | "book_appointment";
export type AssistantResult = { reply: string; actionType: AssistantAction; ready: boolean; draft: AssistantDraft };

type GeminiResponse = { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };

export async function interpretAssistantMessage(spaceId: string, message: string, draft: AssistantDraft = {}): Promise<AssistantResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("A Luma ainda não foi configurada.");
  const db = await readDb(spaceId);
  const context = {
    hoje: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()),
    pacientes: db.patients.filter(item => item.status !== "Arquivado" && item.status !== "Alta").map(item => ({ id: item.id, nome: item.name, telefone: item.phone })),
    locais: db.locations.filter(item => item.active).map(item => ({ id: item.id, nome: item.name })),
    servicos: db.services.filter(item => item.active).map(item => ({ id: item.id, nome: item.name, duracao: item.duration })),
    convenios: db.insurances,
  };
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: "Você é a Luma, assistente operacional do FisioApp. Converse em português brasileiro, de forma curta e acolhedora. Ajude somente a cadastrar paciente ou criar agendamento. Extraia dados da mensagem, preserve o rascunho anterior e peça apenas os dados obrigatórios que faltarem. Cadastro exige nome. Agendamento exige paciente existente, data, horário, local e serviço; convênio é obrigatório quando houver opções cadastradas. Resolva referências como hoje e amanhã usando a data informada. Nunca execute nada: quando estiver completo, devolva ready=true e uma confirmação clara. Não invente IDs, pessoas ou opções; use apenas o contexto." }] },
      contents: [{ role: "user", parts: [{ text: `Contexto do consultório:\n${JSON.stringify(context).slice(0, 26000)}\n\nRascunho atual:\n${JSON.stringify(draft)}\n\nMensagem:\n${message}` }] }],
      generationConfig: { temperature: .1, maxOutputTokens: 1200, responseMimeType: "application/json", responseJsonSchema: {
        type: "object", properties: {
          reply: { type: "string" }, actionType: { type: "string", enum: ["none", "create_patient", "book_appointment"] }, ready: { type: "boolean" },
          draft: { type: "object", properties: {
            name: { type: "string" }, phone: { type: "string" }, email: { type: "string" }, birthDate: { type: "string" }, insurance: { type: "string" }, pregnant: { type: "boolean" }, dueDate: { type: "string" }, babyName: { type: "string" },
            patientId: { type: "string" }, patientName: { type: "string" }, date: { type: "string" }, time: { type: "string" }, locationId: { type: "string" }, locationName: { type: "string" }, serviceId: { type: "string" }, serviceName: { type: "string" }, authorizationCode: { type: "string" }, notes: { type: "string" },
          }, additionalProperties: false },
        }, required: ["reply", "actionType", "ready", "draft"], additionalProperties: false,
      } },
    }), signal: AbortSignal.timeout(35_000), cache: "no-store",
  });
  const result = await response.json() as GeminiResponse;
  if (!response.ok) throw new Error(result.error?.message || "A Luma não conseguiu responder.");
  const raw = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
  if (!raw) throw new Error("A Luma não devolveu uma resposta.");
  return JSON.parse(raw) as AssistantResult;
}

export async function executeAssistantAction(spaceId: string, action: AssistantAction, draft: AssistantDraft) {
  if (action === "create_patient") return updateDb(spaceId, db => {
    const name = String(draft.name || "").trim(), email = String(draft.email || "").trim();
    if (name.length < 2 || name.length > 120 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error("Informe um nome e e-mail válidos.");
    const number = db.patients.reduce((highest, item) => Math.max(highest, Number(/^FPAC(\d+)$/.exec(item.id)?.[1] || 0)), 0) + 1;
    const now = new Date().toISOString();
    const patient: Patient = { id: `FPAC${String(number).padStart(3, "0")}`, name, email, phone: String(draft.phone || "").trim(), birthDate: String(draft.birthDate || ""), insurance: String(draft.insurance || "").trim(), notes: "", pregnant: draft.pregnant === true, dueDate: String(draft.dueDate || ""), babyName: String(draft.babyName || "").trim(), careType: "Default", source: "Luma", referringDoctor: "", status: "", portalAccessActive: false, createdAt: now, updatedAt: now };
    if ((patient.birthDate && !validDate(patient.birthDate)) || (patient.dueDate && !validDate(patient.dueDate)) || (!patient.pregnant && (patient.dueDate || patient.babyName))) throw new Error("Revise os dados da paciente.");
    db.patients.push(patient); return patient;
  });
  if (action === "book_appointment") return updateDb(spaceId, db => {
    const patientId = String(draft.patientId || ""), date = String(draft.date || ""), time = String(draft.time || "");
    const locationId = String(draft.locationId || ""), serviceId = String(draft.serviceId || ""), insurance = String(draft.insurance || "").trim();
    if (!db.patients.some(item => item.id === patientId && item.status !== "Alta" && item.status !== "Arquivado")) throw new Error("Paciente não encontrada.");
    if (!validDate(date) || minutes(time) < 0) throw new Error("Data ou horário inválido.");
    if (db.locations.some(item => item.active) && !db.locations.some(item => item.id === locationId && item.active)) throw new Error("Local de atendimento inválido.");
    const service = db.services.find(item => item.id === serviceId && item.active);
    if (db.services.some(item => item.active) && !service) throw new Error("Tipo de atendimento inválido.");
    if (db.insurances.length && !db.insurances.includes(insurance)) throw new Error("Convênio inválido.");
    const session: Session = { id: crypto.randomUUID(), patientId, date, time, duration: service?.duration || db.config.duration, notes: String(draft.notes || "").trim().slice(0, 2000), status: "Agendado", locationId, serviceId, insurance, authorizationCode: String(draft.authorizationCode || "").trim().slice(0, 80) };
    const conflict = checkSession(db, session); if (conflict) throw new Error(conflict);
    db.sessions.push(session); return [session];
  });
  throw new Error("Não há ação pronta para executar.");
}
