import { getSession, noStore, readPlatform, setSupportSpace } from "../../../../lib/platform";

export const runtime = "nodejs";
async function owner(request: Request) { return (await getSession(request))?.user.role === "owner"; }
export async function GET(request: Request) {
  if (!await owner(request)) return noStore(Response.json({ error: "Acesso exclusivo do Superadmin." }, { status: 403 }));
  const platform = await readPlatform(), now = Date.now();
  const spaces = platform.spaces.filter(space => platform.users.some(user => user.role === "physio" && user.spaceId === space.id)).map(space => {
    const users = platform.users.filter(user => user.spaceId === space.id);
    const live = platform.sessions.filter(session => users.some(user => user.id === session.userId) && (session.lastSeenAt || 0) > now - 120_000);
    const usage = (platform.usageCounters || []).filter(item => item.spaceId === space.id && item.date >= new Date(now - 30 * 86_400_000).toISOString().slice(0, 10)).reduce<Record<string, number>>((total, item) => ({ ...total, [item.feature]: (total[item.feature] || 0) + item.count }), {});
    return { id: space.id, name: space.name, status: space.status, online: live.length, lastSeenAt: Math.max(0, ...platform.sessions.filter(session => users.some(user => user.id === session.userId)).map(session => session.lastSeenAt || 0)), topFeatures: Object.entries(usage).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([feature, count]) => ({ feature, count })) };
  });
  const onlineUsers = platform.sessions.filter(item => (item.lastSeenAt || 0) > now - 120_000).flatMap(item => { const user = platform.users.find(candidate => candidate.id === item.userId); const space = platform.spaces.find(candidate => candidate.id === (user?.role === "owner" && item.supportSpaceId ? item.supportSpaceId : user?.spaceId)); return user && space ? [{ id: user.id, name: user.name || user.email, spaceName: space.name, feature: item.currentFeature || "No sistema", lastSeenAt: item.lastSeenAt }] : []; });
  return noStore(Response.json({ spaces, onlineUsers }));
}
export async function POST(request: Request) {
  if (!await owner(request)) return noStore(Response.json({ error: "Acesso exclusivo do Superadmin." }, { status: 403 }));
  try { const body = await request.json(), spaceId = body.spaceId ? String(body.spaceId) : null; await setSupportSpace(request, spaceId); return noStore(Response.json({ ok: true, spaceId })); }
  catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível abrir o consultório." }, { status: 400 })); }
}
