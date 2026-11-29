import { getSession, noStore } from "../../../../lib/platform";
import { validDate } from "../../../../lib/store";

export const runtime = "nodejs";

type GeminiResponse = { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>; error?: { message?: string } };

export async function POST(request: Request) {
  const session = await getSession(request);
  if (!session?.space || session.user.role === "patient" || session.user.mustChangePassword) {
    return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  }
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return noStore(Response.json({ error: "A Luma ainda não foi configurada." }, { status: 503 }));

  try {
    const body = await request.json() as { date?: unknown; appointments?: unknown; pending?: unknown };
    const date = typeof body.date === "string" ? body.date : "";
    if (!validDate(date)) throw new Error("Data inválida.");
    const appointments = Math.max(0, Math.min(100, Number(body.appointments) || 0));
    const pending = Math.max(0, Math.min(999, Number(body.pending) || 0));
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: "Crie uma mensagem breve para abrir o painel diário de uma fisioterapeuta. O tom deve ser humano, elegante, acolhedor e motivador, sem clichês exagerados, promessas de cura, diagnóstico, conselho clínico, emojis ou exclamações. Faça uma mensagem diferente a cada data. Considere apenas o ritmo geral informado, sem mencionar números, agenda, pendências, pacientes ou inteligência artificial. O título deve formar uma frase natural ao juntar as duas partes. Use português brasileiro." }] },
        contents: [{ role: "user", parts: [{ text: `Data: ${date}. Ritmo do dia: ${appointments === 0 ? "sem atendimentos" : appointments <= 3 ? "leve" : appointments <= 7 ? "moderado" : "intenso"}. Há ${pending ? "tarefas que pedem atenção" : "tranquilidade operacional"}.` }] }],
        generationConfig: {
          temperature: 0.9, maxOutputTokens: 180, responseMimeType: "application/json",
          responseJsonSchema: {
            type: "object", properties: {
              lead: { type: "string", description: "Primeira parte do título, com 2 a 6 palavras." },
              emphasis: { type: "string", description: "Segunda parte do título, com 3 a 8 palavras, que completa a primeira." },
              support: { type: "string", description: "Uma frase de apoio com 8 a 18 palavras." },
            }, required: ["lead", "emphasis", "support"], additionalProperties: false,
          },
        },
      }), signal: AbortSignal.timeout(20_000), cache: "no-store",
    });
    const result = await response.json() as GeminiResponse;
    if (!response.ok) throw new Error(result.error?.message || "Não foi possível criar a mensagem do dia.");
    const raw = result.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!raw) throw new Error("A Luma não devolveu uma mensagem.");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean = (value: unknown, limit: number) => String(value || "").replace(/[\r\n]+/g, " ").trim().slice(0, limit);
    const message = { lead: clean(parsed.lead, 70), emphasis: clean(parsed.emphasis, 90), support: clean(parsed.support, 180) };
    if (!message.lead || !message.emphasis || !message.support) throw new Error("A mensagem recebida está incompleta.");
    return noStore(Response.json(message));
  } catch (error) {
    return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível criar a mensagem do dia." }, { status: 400 }));
  }
}
