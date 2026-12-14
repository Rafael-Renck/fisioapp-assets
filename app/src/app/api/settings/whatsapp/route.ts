import { getSession, isManager, noStore, updatePlatform } from "../../../../lib/platform";

export const runtime = "nodejs";
const digits = (value: unknown) => String(value || "").replace(/\D/g, "");

export async function GET(request: Request) {
  const session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !isManager(session.user.role)) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 403 }));
  const coexyConfigured = !!process.env.COEXY_API_KEY && !!(process.env.COEXY_MCP_URL || process.env.COEXY_API_BASE_URL);
  const metaConfigured = !!(process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_VERIFY_TOKEN && process.env.WHATSAPP_APP_SECRET);
  return noStore(Response.json({ phone: session.user.whatsappPhone || "", configured: coexyConfigured || metaConfigured, provider: coexyConfigured ? "coexy" : metaConfigured ? "meta" : null }));
}

export async function PUT(request: Request) {
  const session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !isManager(session.user.role)) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 403 }));
  try {
    const phone = digits((await request.json()).phone);
    if (phone && (phone.length < 12 || phone.length > 15)) throw new Error("Informe o número com código do país e DDD, por exemplo 5581999999999.");
    await updatePlatform(platform => {
      if (phone && platform.users.some(user => user.id !== session.user.id && digits(user.whatsappPhone) === phone)) throw new Error("Este WhatsApp já está vinculado a outro usuário.");
      const user = platform.users.find(item => item.id === session.user.id); if (!user) throw new Error("Usuário não encontrado.");
      user.whatsappPhone = phone; platform.whatsappConversations = (platform.whatsappConversations || []).filter(item => item.userId !== user.id);
    });
    return noStore(Response.json({ phone }));
  } catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível salvar." }, { status: 400 })); }
}
