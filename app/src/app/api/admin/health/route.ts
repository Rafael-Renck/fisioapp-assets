import { getSession, noStore, readPlatform, spaceAccess } from "../../../../lib/platform";
import { patientIsActive, readDb } from "../../../../lib/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const access = await getSession(request);
  if (access?.user.role !== "owner" || access.supportMode) return noStore(Response.json({ error: "Acesso exclusivo do Superadmin." }, { status: 403 }));
  const platform = await readPlatform(), now = Date.now(), today = new Date(now).toISOString().slice(0, 10), since30 = new Date(now - 30 * 86_400_000).toISOString().slice(0, 10);
  const spaces = platform.spaces.filter(space => space.id !== access.user.spaceId && platform.users.some(user => user.role === "physio" && user.spaceId === space.id));
  const clinics = await Promise.all(spaces.map(async space => {
    const db = await readDb(space.id), users = platform.users.filter(user => user.spaceId === space.id), sessions = platform.sessions.filter(item => users.some(user => user.id === item.userId));
    const lastAccess = Math.max(0, ...sessions.map(item => item.lastSeenAt || 0));
    const usage = (platform.usageCounters || []).filter(item => item.spaceId === space.id && item.date >= since30);
    const activeDays = new Set(usage.map(item => item.date)).size, interactions = usage.reduce((sum, item) => sum + item.count, 0);
    const resources = Object.entries(usage.reduce<Record<string, number>>((result, item) => ({ ...result, [item.feature]: (result[item.feature] || 0) + item.count }), {})).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count }));
    const accessInfo = spaceAccess(space), oldEnough = Date.parse(space.createdAt) < now - 7 * 86_400_000;
    const inactiveDays = lastAccess ? Math.floor((now - lastAccess) / 86_400_000) : null;
    const lowActivity = oldEnough && (inactiveDays === null || inactiveDays >= 7 || activeDays < 2);
    const demoExpiring = accessInfo.mode === "demo" && accessInfo.daysRemaining !== null && accessInfo.daysRemaining <= 7;
    return { id: space.id, name: space.name, plan: space.plan, status: space.status, createdAt: space.createdAt, lastAccess: lastAccess || null, activeDays, interactions, patients: db.patients.length, activePatients: db.patients.filter(patientIsActive).length, appointments: db.sessions.length, appointments30: db.sessions.filter(item => item.date >= since30 && item.date <= today).length, resources, access: accessInfo, lowActivity, demoExpiring };
  }));
  clinics.sort((a, b) => Number(b.demoExpiring) - Number(a.demoExpiring) || Number(b.lowActivity) - Number(a.lowActivity) || (b.lastAccess || 0) - (a.lastAccess || 0));
  return noStore(Response.json({ clinics, summary: { total: clinics.length, active: clinics.filter(item => !item.lowActivity && item.status === "active").length, lowActivity: clinics.filter(item => item.lowActivity).length, demosExpiring: clinics.filter(item => item.demoExpiring).length, online: clinics.filter(item => item.lastAccess && item.lastAccess > now - 120_000).length } }));
}
