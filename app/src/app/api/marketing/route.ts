import { clinicalSpace, forbidden, getSession, noStore } from "../../../lib/platform";
import { errorResponse, readDb, requireObject, updateDb, type Database, type MarketingProfile } from "../../../lib/store";

export const runtime = "nodejs";

type GeminiResponse = { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
const requests = new Map<string, number[]>();
const emptyProfile: MarketingProfile = { specialties: "", audience: "", tone: "Acolhedor, claro e profissional", goals: "", differentiators: "", city: "" };

function clean(value: unknown, limit: number) { return String(value || "").trim().slice(0, limit); }
function validatedProfile(body: Record<string, unknown>): MarketingProfile {
  const profile = {
    specialties: clean(body.specialties, 500), audience: clean(body.audience, 500), tone: clean(body.tone, 300),
    goals: clean(body.goals, 500), differentiators: clean(body.differentiators, 700), city: clean(body.city, 120),
  };
  if (!profile.tone) profile.tone = emptyProfile.tone;
  return profile;
}
function rateLimit(userId: string) {
  const now = Date.now(), recent = (requests.get(userId) || []).filter(time => now - time < 60_000);
  if (recent.length >= 15) throw new Error("Muitas solicitações em pouco tempo. Aguarde um minuto.");
  recent.push(now); requests.set(userId, recent);
}
function redact(text: string, db: Database) {
  let result = text.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[e-mail]").replace(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?\d{4,5}[-.\s]?\d{4}/g, "[telefone]").replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[documento]");
  for (const patient of db.patients) {
    if (patient.name.length >= 3) result = result.replace(new RegExp(patient.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "[paciente]");
  }
  return result.replace(/\s+/g, " ").trim().slice(0, 240);
}
function clinicalContext(db: Database) {
  const serviceCounts = new Map<string, number>();
  const careCounts = new Map<string, number>();
  for (const session of db.sessions) {
    const service = db.services.find(item => item.id === session.serviceId)?.name;
    if (service) serviceCounts.set(service, (serviceCounts.get(service) || 0) + 1);
  }
  for (const patient of db.patients) {
    const care = patient.careType && patient.careType !== "Default" ? patient.careType : "";
    if (care) careCounts.set(care, (careCounts.get(care) || 0) + 1);
  }
  const top = (map: Map<string, number>) => [...map].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, count]) => `${name} (${count})`).join(", ");
  const themes: string[] = [];
  for (const entry of db.clinicalEntries.slice(-80)) {
    const data = entry.data as unknown as Record<string, unknown>;
    const values = entry.kind === "anamnesis" ? [data.chiefComplaint, data.goals, data.proposedTreatment] : entry.kind === "plan" ? [data.diagnosis, ...(Array.isArray(data.goals) ? data.goals : [])] : [];
    for (const value of values) {
      const theme = redact(String(value || ""), db);
      if (theme.length >= 8 && !themes.includes(theme)) themes.push(theme);
      if (themes.length >= 18) break;
    }
    if (themes.length >= 18) break;
  }
  return `Dados agregados do consultório, sem identificação de pacientes:\n- Tipos de atendimento mais frequentes: ${top(serviceCounts) || "não informado"}\n- Perfis de cuidado cadastrados: ${top(careCounts) || "não informado"}\n- Temas clínicos recorrentes, use apenas como inspiração educativa e nunca como relato de caso: ${themes.join(" | ") || "não informado"}.`;
}
function profileContext(profile: MarketingProfile, displayName: string) {
  return `Profissional/marca: ${displayName || "FisioApp"}. Especialidades: ${profile.specialties || "não informadas"}. Público: ${profile.audience || "não informado"}. Tom de voz: ${profile.tone}. Objetivos: ${profile.goals || "não informados"}. Diferenciais: ${profile.differentiators || "não informados"}. Cidade/região: ${profile.city || "não informada"}.`;
}
async function gemini(system: string, contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>, jsonSchema?: Record<string, unknown>) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("A Luma ainda não foi configurada.");
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({ system_instruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.85, maxOutputTokens: 2400, ...(jsonSchema ? { responseMimeType: "application/json", responseJsonSchema: jsonSchema } : {}) } }),
  });
  const result = await response.json() as GeminiResponse;
  if (!response.ok) throw new Error(result.error?.message || "Não foi possível gerar o conteúdo.");
  const text = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
  if (!text) throw new Error("A Luma não devolveu conteúdo.");
  return text;
}

export async function GET(request: Request) {
  const spaceId = await clinicalSpace(request); if (!spaceId) return forbidden();
  const db = await readDb(spaceId);
  return noStore(Response.json({ profile: { ...emptyProfile, ...db.profile.marketingProfile }, professionalName: db.profile.displayName, contextSummary: { patients: db.patients.length, sessions: db.sessions.filter(item => item.status === "Realizado").length, records: db.clinicalEntries.length } }));
}

export async function PUT(request: Request) {
  const spaceId = await clinicalSpace(request); if (!spaceId) return forbidden();
  try {
    const profile = validatedProfile(requireObject(await request.json()));
    await updateDb(spaceId, db => { db.profile.marketingProfile = profile; });
    return noStore(Response.json({ profile }));
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  const session = await getSession(request), spaceId = await clinicalSpace(request);
  if (!session || !spaceId) return forbidden();
  try {
    rateLimit(session.user.id);
    const body = requireObject(await request.json()), action = clean(body.action, 20), useClinicalContext = body.useClinicalContext === true;
    const db = await readDb(spaceId), marketingProfile = { ...emptyProfile, ...db.profile.marketingProfile };
    const context = `${profileContext(marketingProfile, db.profile.displayName)}${useClinicalContext ? `\n${clinicalContext(db)}` : ""}`;
    const safety = "Você é estrategista de conteúdo para fisioterapeutas e doulas no Brasil. Escreva em português brasileiro. Não faça diagnóstico, promessa de resultado ou conselho individual. Não invente credenciais, depoimentos, números ou casos clínicos. Nunca mencione nem reconstrua uma paciente específica. Produza conteúdo ético, educativo, humano, comercialmente útil e compatível com o perfil informado.";
    if (action === "ideas") {
      const topic = clean(body.topic, 500);
      const raw = await gemini(`${safety}\n${context}`, [{ role: "user", parts: [{ text: `Crie 4 ideias diferentes de conteúdo para redes sociais. Tema ou pedido do profissional: ${topic || "sugira os melhores temas para o momento"}. Varie formatos e estágios do funil. Entregue conteúdo utilizável, sem hashtags genéricas em excesso.` }] }], {
        type: "object", properties: { ideas: { type: "array", minItems: 4, maxItems: 4, items: { type: "object", properties: { title: { type: "string" }, format: { type: "string" }, objective: { type: "string" }, hook: { type: "string" }, outline: { type: "array", items: { type: "string" } }, caption: { type: "string" }, prompt: { type: "string" } }, required: ["title", "format", "objective", "hook", "outline", "caption", "prompt"], additionalProperties: false } } }, required: ["ideas"], additionalProperties: false,
      });
      return noStore(Response.json(JSON.parse(raw)));
    }
    if (action === "chat") {
      const message = clean(body.message, 2000); if (!message) throw new Error("Escreva sua mensagem.");
      const history = Array.isArray(body.history) ? body.history.slice(-8).flatMap(item => {
        if (!item || typeof item !== "object") return [];
        const record = item as Record<string, unknown>, role = record.role === "assistant" ? "model" : "user", text = clean(record.content, 2000);
        return text ? [{ role: role as "user" | "model", parts: [{ text }] }] : [];
      }) : [];
      const answer = await gemini(`${safety}\n${context}\nAjude também a melhorar ideias, roteiros, legendas, calendários editoriais e prompts para ferramentas de IA. Seja direto, criativo e prático.`, [...history, { role: "user", parts: [{ text: message }] }]);
      return noStore(Response.json({ answer }));
    }
    throw new Error("Ação de marketing inválida.");
  } catch (error) { return errorResponse(error); }
}
