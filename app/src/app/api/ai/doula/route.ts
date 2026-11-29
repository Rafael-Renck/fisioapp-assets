import { canAccessClinical, getSession, noStore } from "../../../../lib/platform";
import { readDb } from "../../../../lib/store";

export const runtime = "nodejs";
type GeminiResponse = { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };
const requests = new Map<string, number[]>();

function allowed(userId: string) {
  const now = Date.now();
  const recent = (requests.get(userId) || []).filter(time => now - time < 60_000);
  if (recent.length >= 6) return false;
  recent.push(now); requests.set(userId, recent); return true;
}

export async function POST(request: Request) {
  const session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !canAccessClinical(session.user.role)) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  if (!allowed(session.user.id)) return noStore(Response.json({ error: "Muitas solicitações em pouco tempo. Aguarde um minuto." }, { status: 429 }));
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return noStore(Response.json({ error: "A Luma ainda não foi configurada." }, { status: 503 }));
  try {
    const db = await readDb(session.space.id);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Recife", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const context = db.doulaContracts.flatMap(contract => {
      const patient = db.patients.find(item => item.id === contract.patientId);
      if (!patient || patient.status === "Arquivado" || patient.status === "Alta" || !patient.pregnant || !patient.dueDate) return [];
      const monitoring = db.contractionMonitorings.find(item => item.patientId === patient.id && !item.endedAt);
      return [{
        patientId: patient.id, contractId: contract.id, dueDate: patient.dueDate, babyNameProvided: Boolean(patient.babyName?.trim()),
        contractAmountCents: contract.amountCents, contractDate: contract.createdAt.slice(0, 10),
        deposit: contract.deposit ? { dueDate: contract.deposit.dueDate || null, paid: Boolean(contract.deposit.paidAt) } : null,
        installments: contract.installments.map(item => ({ dueDate: item.dueDate, paid: Boolean(item.paidAt) })),
        backupProvided: Boolean(contract.details?.backupName?.trim() && contract.details?.backupPhone?.trim()),
        clientPhoneProvided: Boolean(patient.phone?.trim() || contract.details?.clientPhone?.trim()), activeContractionMonitoring: Boolean(monitoring),
      }];
    });
    if (!context.length) return noStore(Response.json({ summary: "Não há gestantes com contrato e DPP para analisar.", preparations: [] }));
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: "Você auxilia uma doula a organizar sua agenda de partos. Avalie somente dados administrativos fornecidos: proximidade da DPP, contato, nome do bebê, doula backup, pagamentos e monitoramento de contrações. Não ofereça diagnóstico, previsão do início do trabalho de parto, decisão obstétrica ou recomendação clínica. Gere alertas práticos e concisos, priorizando DPP próxima, DPP ultrapassada, cadastro incompleto e pendências financeiras vencidas." }] },
        contents: [{ role: "user", parts: [{ text: `Data de referência: ${today}\nContratos anonimizados:\n${JSON.stringify(context).slice(0, 28_000)}` }] }],
        generationConfig: { temperature: 0.15, maxOutputTokens: 1700, responseMimeType: "application/json", responseJsonSchema: {
          type: "object", properties: {
            summary: { type: "string" }, preparations: { type: "array", items: { type: "object", properties: {
              patientId: { type: "string" }, title: { type: "string" }, reason: { type: "string" }, action: { type: "string" },
              severity: { type: "string", enum: ["alta", "media", "baixa"] },
            }, required: ["patientId", "title", "reason", "action", "severity"], additionalProperties: false } },
          }, required: ["summary", "preparations"], additionalProperties: false,
        } },
      }), signal: AbortSignal.timeout(35_000), cache: "no-store",
    });
    const result = await response.json() as GeminiResponse;
    if (!response.ok) throw new Error(result.error?.message || "A Luma não conseguiu analisar a agenda de partos.");
    const raw = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!raw) throw new Error("A Luma não devolveu a análise.");
    const parsed = JSON.parse(raw) as { summary?: unknown; preparations?: unknown };
    const patientIds = new Set(context.map(item => item.patientId));
    const preparations = Array.isArray(parsed.preparations) ? parsed.preparations.flatMap(item => {
      if (!item || typeof item !== "object") return [];
      const value = item as Record<string, unknown>, patientId = typeof value.patientId === "string" ? value.patientId : "";
      if (!patientIds.has(patientId)) return [];
      const severity = value.severity === "alta" || value.severity === "media" || value.severity === "baixa" ? value.severity : "baixa";
      return [{ patientId, title: String(value.title || "Preparação").slice(0, 120), reason: String(value.reason || "").slice(0, 300), action: String(value.action || "").slice(0, 180), severity }];
    }).slice(0, 10) : [];
    return noStore(Response.json({ summary: typeof parsed.summary === "string" ? parsed.summary.trim().slice(0, 500) : "Agenda de partos analisada.", preparations }));
  } catch (error) {
    return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível analisar a agenda de partos." }, { status: 400 }));
  }
}
