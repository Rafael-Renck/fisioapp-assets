import { randomUUID } from "node:crypto";
import { noStore, validEmail } from "../../../../lib/platform";
import { errorResponse, requireObject, updateDb } from "../../../../lib/store";

import { findProfessional as find, publicProfessional } from "../../../../lib/public-professional";
import { publicSlots, publicSlotAvailable } from "../../../../lib/professional-availability";

export const runtime = "nodejs";
const attempts = new Map<string, number[]>();
const clean = (value: unknown, limit: number) => String(value || "").trim().slice(0, limit);
export async function GET(request: Request, context: { params: Promise<{ slug: string }> }) {
  const { slug } = await context.params, found = await find(slug);
  if (!found) return noStore(Response.json({ error: "Página não encontrada." }, { status: 404 }));
  const data = publicProfessional(found, slug), query = new URL(request.url).searchParams;
  if (query.has("slots")) return noStore(Response.json({ slots: publicSlots(found.db, clean(query.get("serviceId"), 80)) }));
  const { media, services, locations, name, registration, ...profile } = data;
  return noStore(Response.json({
    profile: { ...profile, slug, enabled: true, profilePhoto: media.cover?.url || "", galleryImages: media.gallery.map(image => image.url) },
    professional: { displayName: name, registration },
    services, locations,
  }));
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
    const slot = body.requestedSlot == null ? undefined : requireObject(body.requestedSlot);
    const requestedSlot = slot && { date: clean(slot.date, 10), time: clean(slot.time, 5) };
    await updateDb(found.space.id, db => {
      if (!db.publicProfile.enabled || db.publicProfile.slug !== slug) throw new Error("Página não encontrada.");
      if (serviceId && !db.services.some(item => item.id === serviceId && item.active && db.publicProfile.serviceIds.includes(item.id))) throw new Error("Serviço inválido.");
      if (locationId && !db.locations.some(item => item.id === locationId && item.active && db.publicProfile.locationIds.includes(item.id))) throw new Error("Local inválido.");
      if (requestedSlot && !publicSlotAvailable(db, requestedSlot, serviceId)) throw new Error("Esse horário não está mais disponível para solicitar. Escolha outro horário.");
      const preference = requestedSlot ? `${requestedSlot.date.split("-").reverse().join("/")} às ${requestedSlot.time}` : preferredPeriod;
      db.appointmentRequests.push({ id: randomUUID(), name, phone, email, serviceId, locationId, preferredPeriod: preference, requestedSlot, message, status: "new", createdAt: new Date().toISOString() });
    });
    return noStore(Response.json({ ok: true }, { status: 201 }));
  } catch (error) { return noStore(errorResponse(error)); }
}
