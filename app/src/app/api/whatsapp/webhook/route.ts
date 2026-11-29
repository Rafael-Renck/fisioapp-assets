import { createHmac, timingSafeEqual } from "node:crypto";
import { executeAssistantAction, interpretAssistantMessage, type AssistantDraft } from "../../../../lib/assistant-operations";
import { readPlatform, updatePlatform, type WhatsAppConversation } from "../../../../lib/platform";

export const runtime = "nodejs";

type IncomingMessage = { id?: string; from?: string; type?: string; text?: { body?: string } };
type WebhookBody = { entry?: Array<{ changes?: Array<{ value?: { messages?: IncomingMessage[] } }> }> };

const digits = (value: unknown) => String(value || "").replace(/\D/g, "");
const fresh = (item: WhatsAppConversation) => Date.now() - item.updatedAt < 24 * 60 * 60 * 1000;

function validSignature(raw: string, signature: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET?.trim();
  if (!secret || !signature?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"));
  const received = Buffer.from(signature.slice(7));
  return expected.length === received.length && timingSafeEqual(expected, received);
}

async function sendMessage(to: string, body: string) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim(), phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneId) throw new Error("O canal do WhatsApp ainda não foi configurado.");
  const version = process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || "v23.0";
  const response = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(phoneId)}/messages`, {
    method: "POST", headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { preview_url: false, body: body.slice(0, 4096) } }),
    signal: AbortSignal.timeout(20_000), cache: "no-store",
  });
  if (!response.ok) throw new Error(`O WhatsApp recusou a resposta (${response.status}).`);
}

async function handleMessage(message: IncomingMessage) {
  const phone = digits(message.from), text = message.text?.body?.trim().slice(0, 2000) || "";
  if (!phone || message.type !== "text" || !text) return;
  const platform = await readPlatform();
  const user = platform.users.find(item => item.active !== false && item.spaceId && digits(item.whatsappPhone) === phone);
  if (!user?.spaceId) { await sendMessage(phone, "Este número ainda não está autorizado no FisioApp. Peça ao administrador para vinculá-lo ao seu usuário."); return; }
  const conversations = (platform.whatsappConversations || []).filter(fresh);
  const current = conversations.find(item => item.phone === phone && item.userId === user.id);
  const normalized = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (["cancelar", "recomecar", "reiniciar"].includes(normalized)) {
    await updatePlatform(data => { data.whatsappConversations = (data.whatsappConversations || []).filter(item => item.phone !== phone); });
    await sendMessage(phone, "Conversa reiniciada. O que você precisa fazer?"); return;
  }
  if (normalized === "confirmar") {
    if (!current?.pending) { await sendMessage(phone, "Não há nenhuma ação aguardando confirmação."); return; }
    const result = await executeAssistantAction(user.spaceId, current.pending.actionType, current.draft);
    await updatePlatform(data => { data.whatsappConversations = (data.whatsappConversations || []).filter(item => item.phone !== phone); });
    const name = current.pending.actionType === "create_patient" && !Array.isArray(result) && "name" in result ? result.name : "";
    await sendMessage(phone, current.pending.actionType === "create_patient" ? `Paciente ${name} cadastrada com sucesso.` : "Agendamento criado com sucesso."); return;
  }
  const result = await interpretAssistantMessage(user.spaceId, text, current?.draft as AssistantDraft || {});
  await updatePlatform(data => {
    const active = (data.whatsappConversations || []).filter(item => fresh(item) && item.phone !== phone);
    active.push({ phone, userId: user.id, draft: result.draft, pending: result.ready && result.actionType !== "none" ? { actionType: result.actionType, reply: result.reply } : undefined, updatedAt: Date.now() });
    data.whatsappConversations = active;
  });
  await sendMessage(phone, result.ready && result.actionType !== "none" ? `${result.reply}\n\nResponda *CONFIRMAR* para salvar ou escreva a correção desejada.` : result.reply);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const valid = url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === process.env.WHATSAPP_VERIFY_TOKEN;
  return valid ? new Response(url.searchParams.get("hub.challenge") || "", { status: 200 }) : new Response("Verificação inválida.", { status: 403 });
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-hub-signature-256"))) return new Response("Assinatura inválida.", { status: 401 });
  try {
    const body = JSON.parse(raw) as WebhookBody;
    const messages = body.entry?.flatMap(entry => entry.changes?.flatMap(change => change.value?.messages || []) || []) || [];
    for (const message of messages) await handleMessage(message);
    return new Response("EVENT_RECEIVED", { status: 200 });
  } catch (error) {
    console.error("Falha no webhook do WhatsApp:", error);
    return new Response("EVENT_RECEIVED", { status: 200 });
  }
}
