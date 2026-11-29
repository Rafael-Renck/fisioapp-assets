import { randomUUID } from "node:crypto";
import { canUseSpace, noStore, readPlatform, validEmail } from "../../../../lib/platform";
import { errorResponse, readDb, requireObject, updateDb } from "../../../../lib/store";

export const runtime = "nodejs";
const attempts = new Map<string, number[]>();
const clean = (value: unknown, limit: number) => String(value || "").trim().slice(0, limit);
async function find(slug: string) {
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) return null;
  const platform = await readPlatform();
  for (const space of platform.spaces) { if (!canUseSpace(space)) continue; const db = await readDb(space.id); if (db.publicProfile.enabled && db.publicProfile.slug === slug) return { space, db }; }
  return null;
}
export async function GET(_request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params, found = await find(slug);
  if (!found) return noStore(Response.json({ error: "Página não encontrada." }, { status: 404 }));
  const { db } = found;
  return noStore(Response.json({ profile: db.publicProfile, professional: db.profile, services: db.services.filter(item => item.active && db.publicProfile.serviceIds.includes(item.id)).map(({ id, name, duration }) => ({ id, name, duration })), locations: db.locations.filter(item => item.active && db.publicProfile.locationIds.includes(item.id)).map(({ id, name, address }) => ({ id, name, address })) }));
}
export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await context.params, found = await find(slug); if (!found) return noStore(Response.json({ error: "Página não encontrada." }, { status: 404 }));
    const body = requireObject(await request.json());
    if (clean(body.website, 100)) return noStore(Response.json({ ok: true }, { status: 201 }));
    const key = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anonymous", now = Date.now(), recent = (attempts.get(key) || []).filter(time => now - time < 3_600_000);
    if (recent.length >= 5) return noStore(Response.json({ error: "Muitas solicitações. Tente novamente mais tarde." }, { status: 429 }));
    attempts.set(key, [...recent, now]);
    const name = clean(body.name, 120), phone = clean(body.phone, 30), email = clean(body.email, 254), serviceId = clean(body.serviceId, 80), locationId = clean(body.locationId, 80), preferredPeriod = clean(body.preferredPeriod, 100), message = clean(body.message, 600);
    if (!name || name.length < 2 || !phone || phone.replace(/\D/g, "").length < 10 || body.consent !== true) throw new Error("Informe nome, telefone e aceite o uso dos dados para contato.");
    if (email && !validEmail(email)) throw new Error("Informe um e-mail válido.");
    if (serviceId && !found.db.services.some(item => item.id === serviceId && item.active && found.db.publicProfile.serviceIds.includes(item.id))) throw new Error("Serviço inválido.");
    if (locationId && !found.db.locations.some(item => item.id === locationId && item.active && found.db.publicProfile.locationIds.includes(item.id))) throw new Error("Local inválido.");
    await updateDb(found.space.id, db => { db.appointmentRequests.push({ id: randomUUID(), name, phone, email, serviceId, locationId, preferredPeriod, message, status: "new", createdAt: new Date().toISOString() }); });
    return noStore(Response.json({ ok: true }, { status: 201 }));
  } catch (error) { return errorResponse(error); }
}
