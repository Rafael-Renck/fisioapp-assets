import { randomUUID } from "node:crypto";
import { getSession, noStore, readPlatform, updatePlatform, type SupportTicket } from "../../../lib/platform";
import { requireObject } from "../../../lib/store";

export const runtime = "nodejs";
const clean = (value: unknown, limit: number) => String(value || "").trim().slice(0, limit);
const attachment = (value: unknown) => { const data = String(value || ""); if (!data) return ""; if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data) || data.length > 750_000) throw new Error("A captura de tela deve ter até 500 KB."); return data; };

export async function GET(request: Request) {
  const session = await getSession(request); if (!session) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  const platform = await readPlatform(), owner = session.user.role === "owner";
  const tickets = (platform.supportTickets || []).filter(item => owner || item.spaceId === session.space?.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const spaces = owner ? Object.fromEntries(platform.spaces.map(item => [item.id, item.name])) : {};
  return noStore(Response.json({ owner, tickets, spaces }));
}
export async function POST(request: Request) {
  const session = await getSession(request); if (!session?.space || session.user.role === "owner" || session.user.role === "patient") return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  try { const body = requireObject(await request.json()), category = String(body.category) as SupportTicket["category"], priority = String(body.priority) as SupportTicket["priority"], subject = clean(body.subject, 120), description = clean(body.description, 4000), now = new Date().toISOString(); if (!(["duvida","erro","financeiro","sugestao"].includes(category)) || !(["baixa","normal","alta","urgente"].includes(priority)) || subject.length < 4 || description.length < 10) throw new Error("Preencha o assunto e descreva como podemos ajudar."); const ticket: SupportTicket = { id: randomUUID(), spaceId: session.space.id, openedBy: session.user.id, category, subject, description, priority, status: "novo", attachment: attachment(body.attachment), attachmentName: clean(body.attachmentName, 120), context: { path: clean(body.path, 180), userAgent: clean(request.headers.get("user-agent"), 240), createdAt: now }, messages: [], createdAt: now, updatedAt: now }; await updatePlatform(platform => { platform.supportTickets ||= []; platform.supportTickets.push(ticket); }); return noStore(Response.json(ticket, { status: 201 })); }
  catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível abrir o chamado." }, { status: 400 })); }
}
export async function PATCH(request: Request) {
  const session = await getSession(request); if (!session || session.user.role === "patient") return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  try { const body = requireObject(await request.json()), id = String(body.id || ""), action = String(body.action || ""); const result = await updatePlatform(platform => { const ticket = (platform.supportTickets || []).find(item => item.id === id); if (!ticket || session.user.role !== "owner" && ticket.spaceId !== session.space?.id) throw new Error("Chamado não encontrado."); if (action === "reply") { const text = clean(body.text, 3000); if (!text) throw new Error("Escreva uma resposta."); ticket.messages.push({ id: randomUUID(), authorId: session.user.id, authorName: session.user.name || session.user.email, role: session.user.role === "owner" ? "suporte" : "cliente", text, createdAt: new Date().toISOString() }); ticket.status = session.user.role === "owner" ? "aguardando_cliente" : "novo"; } else if (action === "status" && session.user.role === "owner") { const status = String(body.status) as SupportTicket["status"]; if (!["novo","em_atendimento","aguardando_cliente","resolvido"].includes(status)) throw new Error("Status inválido."); ticket.status = status; } else throw new Error("Ação inválida."); ticket.updatedAt = new Date().toISOString(); return ticket; }); return noStore(Response.json(result)); }
  catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível atualizar o chamado." }, { status: 400 })); }
}
