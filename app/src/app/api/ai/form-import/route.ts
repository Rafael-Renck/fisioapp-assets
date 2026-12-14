import { randomUUID } from "node:crypto";
import { noStore, settingsSpace } from "../../../../lib/platform";
import type { ClinicalFormField } from "../../../../lib/store";

export const runtime = "nodejs";
type GeminiResponse = { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };

export async function POST(request: Request) {
  const spaceId = await settingsSpace(request);
  if (!spaceId) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return noStore(Response.json({ error: "A Luma ainda não foi configurada." }, { status: 503 }));
  try {
    const body = await request.json() as { file?: unknown; mimeType?: unknown; fileName?: unknown; specialty?: unknown };
    const file = typeof body.file === "string" ? body.file : "", mimeType = typeof body.mimeType === "string" ? body.mimeType : "", fileName = typeof body.fileName === "string" ? body.fileName.slice(0, 180) : "modelo", specialty = typeof body.specialty === "string" ? body.specialty.slice(0, 80) : "Fisioterapia";
    if (!file || file.length > 10_500_000 || !["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(mimeType) || !/^[A-Za-z0-9+/=]+$/.test(file)) throw new Error("Envie um PDF ou imagem de até 7 MB.");
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(50_000),
      body: JSON.stringify({
        system_instruction: { parts: [{ text: "Você é a Luma e converte modelos de avaliação fisioterapêutica em campos digitais. Extraia somente campos que o profissional deve preencher. Ignore nomes e respostas já preenchidas de pacientes, cabeçalhos, rodapés, assinaturas e dados pessoais. Preserve a ordem do documento. Use texto longo para perguntas abertas, número para medidas exclusivamente numéricas, data para datas e lista somente quando opções explícitas existirem. O resultado será um rascunho obrigatoriamente revisado pelo profissional." }] },
        contents: [{ role: "user", parts: [{ text: `Analise o arquivo “${fileName}” para a especialidade “${specialty}” e proponha até 30 campos reutilizáveis para um prontuário clínico dessa especialidade.` }, { inline_data: { mime_type: mimeType, data: file } }] }],
        generationConfig: { temperature: .1, maxOutputTokens: 3000, responseMimeType: "application/json", responseJsonSchema: { type: "object", properties: { title: { type: "string" }, fields: { type: "array", maxItems: 30, items: { type: "object", properties: { label: { type: "string" }, type: { type: "string", enum: ["text", "textarea", "number", "date", "select"] }, required: { type: "boolean" }, options: { type: "array", items: { type: "string" }, maxItems: 30 } }, required: ["label", "type", "required", "options"], additionalProperties: false } }, warnings: { type: "array", items: { type: "string" }, maxItems: 8 } }, required: ["title", "fields", "warnings"], additionalProperties: false } },
      }),
    });
    const result = await response.json() as GeminiResponse;
    if (!response.ok) throw new Error(result.error?.message || "A Luma não conseguiu analisar o arquivo.");
    const raw = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!raw) throw new Error("A Luma não encontrou campos no documento.");
    const parsed = JSON.parse(raw) as { title?: unknown; fields?: unknown; warnings?: unknown };
    if (!Array.isArray(parsed.fields)) throw new Error("A estrutura recebida não pôde ser interpretada.");
    const fields: ClinicalFormField[] = parsed.fields.slice(0, 30).flatMap(value => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return [];
      const item = value as Record<string, unknown>, label = String(item.label || "").trim().slice(0, 120), type = String(item.type || "text") as ClinicalFormField["type"];
      const options = Array.isArray(item.options) ? item.options.map(option => String(option).trim().slice(0, 120)).filter(Boolean).slice(0, 30) : [];
      if (!label || !["text", "textarea", "number", "date", "select"].includes(type) || type === "select" && options.length < 2) return [];
      return [{ id: randomUUID(), label, type, required: item.required === true, options: type === "select" ? options : [] }];
    });
    if (!fields.length) throw new Error("Nenhum campo reutilizável foi identificado. Tente um arquivo mais nítido.");
    return noStore(Response.json({ title: String(parsed.title || fileName).slice(0, 120), fields, warnings: Array.isArray(parsed.warnings) ? parsed.warnings.filter((item): item is string => typeof item === "string").slice(0, 8) : [] }));
  } catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível importar o modelo." }, { status: 400 })); }
}
