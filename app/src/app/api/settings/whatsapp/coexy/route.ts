import { getSession, isManager, noStore, readPlatform, updatePlatform } from "../../../../../lib/platform";
import { coexyRequest, type CoexyApiChannel } from "../../../../../lib/coexy";

export const runtime = "nodejs";

function allowed(request: Request) {
  return getSession(request).then(session => session?.space && !session.user.mustChangePassword && isManager(session.user.role) ? session : null);
}

export async function GET(request: Request) {
  const session = await allowed(request);
  if (!session?.space) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 403 }));
  const platform = await readPlatform();
  const channel = (platform.coexyChannels || []).find(item => item.spaceId === session.space!.id);
  return noStore(Response.json({ configured: !!process.env.COEXY_API_KEY, channel: channel ? { id: channel.id, name: channel.name, status: channel.status, connectUrl: channel.connectUrl, phone: channel.displayPhoneNumber || "", connectedAt: channel.connectedAt || null } : null }));
}

export async function POST(request: Request) {
  const session = await allowed(request);
  if (!session?.space) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 403 }));
  try {
    const current = (await readPlatform()).coexyChannels?.find(item => item.spaceId === session.space!.id);
    if (current && current.status !== "disconnected") return noStore(Response.json({ channel: { id: current.id, status: current.status, connectUrl: current.connectUrl, phone: current.displayPhoneNumber || "" } }));
    const channel = await coexyRequest<CoexyApiChannel>("POST", "/channels", { name: `FisioApp — ${session.space.name}` });
    await updatePlatform(platform => {
      platform.coexyChannels = (platform.coexyChannels || []).filter(item => item.spaceId !== session.space!.id);
      platform.coexyChannels.push({ id: channel.id, spaceId: session.space!.id, name: channel.name, status: channel.status, connectUrl: channel.connect_url, phoneNumberId: channel.phone_number_id, wabaId: channel.waba_id, displayPhoneNumber: channel.display_phone_number, channelToken: channel.channel_token, connectedAt: channel.connected_at, updatedAt: new Date().toISOString() });
    });
    return noStore(Response.json({ channel: { id: channel.id, status: channel.status, connectUrl: channel.connect_url, phone: channel.display_phone_number || "" } }, { status: 201 }));
  } catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível criar o canal." }, { status: 400 })); }
}
