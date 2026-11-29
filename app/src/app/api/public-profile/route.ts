import { noStore, readPlatform, settingsSpace } from "../../../lib/platform";
import { errorResponse, readDb, requireObject, updateDb, type PublicProfessionalProfile } from "../../../lib/store";

export const runtime = "nodejs";
const clean = (value: unknown, limit: number) => String(value || "").trim().slice(0, limit);
const slugify = (value: unknown) => clean(value, 80).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export async function GET(request: Request) {
  const spaceId = await settingsSpace(request); if (!spaceId) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  const db = await readDb(spaceId);
  return noStore(Response.json({ profile: db.publicProfile, professional: db.profile, services: db.services.filter(item => item.active), locations: db.locations.filter(item => item.active), requests: db.appointmentRequests.filter(item => item.status === "new").length }));
}

export async function PUT(request: Request) {
  const spaceId = await settingsSpace(request); if (!spaceId) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  try {
    const body = requireObject(await request.json()), slug = slugify(body.slug), enabled = body.enabled === true;
    if (enabled && (slug.length < 3 || slug.length > 60)) throw new Error("Escolha um endereço com 3 a 60 caracteres.");
    if (slug) {
      const platform = await readPlatform();
      for (const space of platform.spaces) if (space.id !== spaceId && (await readDb(space.id)).publicProfile.slug === slug) throw new Error("Este endereço já está sendo usado por outro profissional.");
    }
    const current = await readDb(spaceId);
    const serviceIds = Array.isArray(body.serviceIds) ? body.serviceIds.map(String).filter(id => current.services.some(item => item.id === id && item.active)) : [];
    const locationIds = Array.isArray(body.locationIds) ? body.locationIds.map(String).filter(id => current.locations.some(item => item.id === id && item.active)) : [];
    const profile: PublicProfessionalProfile = { enabled, slug, headline: clean(body.headline, 140), bio: clean(body.bio, 1200), education: clean(body.education, 600), whatsapp: clean(body.whatsapp, 30).replace(/\D/g, ""), instagram: clean(body.instagram, 100).replace(/^@/, ""), serviceIds, locationIds };
    if (profile.whatsapp && profile.whatsapp.length < 10) throw new Error("Informe o WhatsApp com DDD.");
    await updateDb(spaceId, db => { db.publicProfile = profile; });
    return noStore(Response.json(profile));
  } catch (error) { return errorResponse(error); }
}
