import { hasActiveModuleLicense, noStore, readPlatform, settingsSpace } from "../../../lib/platform";
import { errorResponse, readDb, requireObject, updateDb, type PublicProfessionalProfile } from "../../../lib/store";

import { normalizeProfessionalImage, validMediaId } from "../../../lib/professional-image-server";
import { readProfessionalMedia } from "../../../lib/professional-media";

export const runtime = "nodejs";
const clean = (value: unknown, limit: number) => String(value || "").trim().slice(0, limit);
const slugify = (value: unknown) => clean(value, 80).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export async function GET(request: Request) {
  const spaceId = await settingsSpace(request); if (!spaceId) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  const db = await readDb(spaceId);
  return noStore(Response.json({ profile: db.publicProfile, professional: { displayName: db.profile.displayName, registration: db.profile.registration }, canOfferHomeCare: hasActiveModuleLicense((await readPlatform()).spaces.find(item => item.id === spaceId), "home_care"), services: db.services.filter(item => item.active), locations: db.locations.filter(item => item.active), requests: db.appointmentRequests.filter(item => item.status === "new").length }));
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
    const palettes = ["natural", "terracotta", "lavender", "ocean"] as const;
    const palette = palettes.includes(body.palette as typeof palettes[number]) ? body.palette as typeof palettes[number] : "natural";
    const profile: PublicProfessionalProfile = { ...current.publicProfile, enabled, slug, headline: clean(body.headline, 140), bio: clean(body.bio, 1200), education: clean(body.education, 600), whatsapp: clean(body.whatsapp, 30).replace(/\D/g, ""), instagram: clean(body.instagram, 100).replace(/^@/, ""), serviceIds, locationIds, profilePhoto: current.publicProfile.profilePhoto || "", galleryImages: current.publicProfile.galleryImages || [], palette, specialty: clean(body.specialty ?? current.publicProfile.specialty, 100), city: clean(body.city ?? current.publicProfile.city, 100), offersHomeCare: body.offersHomeCare === true && hasActiveModuleLicense((await readPlatform()).spaces.find(item => item.id === spaceId), "home_care"), allowIndexing: body.allowIndexing === true };
    if (profile.whatsapp && profile.whatsapp.length < 10) throw new Error("Informe o WhatsApp com DDD.");
    const saved = await updateDb(spaceId, db => { db.publicProfile = { ...profile, profilePhoto: db.publicProfile.profilePhoto, galleryImages: db.publicProfile.galleryImages, media: db.publicProfile.media }; return db.publicProfile; });
    return noStore(Response.json(saved));
  } catch (error) { return errorResponse(error); }
}

async function readMediaBody(request: Request) {
  const limit = 3_800_000;
  if (Number(request.headers.get("content-length") || 0) > limit) throw new Error("Envie versões menores das imagens.");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Dados de imagem não encontrados.");
  const pieces: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); throw new Error("Envie versões menores das imagens."); }
    pieces.push(value);
  }
  return requireObject(JSON.parse(Buffer.concat(pieces).toString("utf8")));
}

export async function PATCH(request: Request) {
  const spaceId = await settingsSpace(request); if (!spaceId) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  if (request.headers.get("sec-fetch-site") === "cross-site") return noStore(Response.json({ error: "Origem não autorizada." }, { status: 403 }));
  try {
    const body = await readMediaBody(request);
    const snapshot = await readDb(spaceId), name = snapshot.profile.displayName;
    const before = readProfessionalMedia(snapshot.publicProfile, name);
    if (body.revision !== before.revision) return noStore(Response.json({ error: "As imagens mudaram em outra aba. Atualize a página antes de continuar." }, { status: 409 }));
    const next = { ...before, revision: before.revision + 1 };
    if (body.action === "remove_media") {
      if (!validMediaId(body.id)) throw new Error("Imagem não encontrada.");
      if (next.cover?.id === body.id) next.cover = null;
      else if (next.logo?.id === body.id) next.logo = null;
      else if (next.gallery.some(item => item.id === body.id)) next.gallery = next.gallery.filter(item => item.id !== body.id);
      else throw new Error("Imagem não encontrada.");
    } else if (body.action === "publish_media") {
      if (body.confirmed !== true) throw new Error("Revise as imagens e confirme a publicação.");
      if (!Array.isArray(body.gallery) || body.gallery.length > 6) throw new Error("A galeria aceita até seis imagens.");
      if (body.gallery.length > 0 && body.gallery.length < 3 && body.gallery.some(item => !before.gallery.some(image => image.id === (item as { id?: unknown } | null)?.id))) throw new Error("Adicione pelo menos três fotos para publicar uma galeria nova.");
      const prior = new Map([before.cover, before.logo, ...before.gallery].filter(item => item !== null).map(item => [item.id, item]));
      const previous = (candidate: unknown) => prior.get(String((candidate as { id?: unknown } | null)?.id || ""));
      next.cover = body.cover ? await normalizeProfessionalImage(body.cover, "cover", name, 0, previous(body.cover)) : null;
      next.logo = body.logo ? await normalizeProfessionalImage(body.logo, "logo", name, 0, previous(body.logo)) : null;
      next.gallery = [];
      for (const [i, candidate] of body.gallery.entries()) next.gallery.push(await normalizeProfessionalImage(candidate, "gallery", name, i, previous(candidate)));
      const ids = [next.cover, next.logo, ...next.gallery].filter(item => item !== null).map(item => item.id);
      if (new Set(ids).size !== ids.length) throw new Error("Escolha imagens diferentes para a galeria.");
    } else throw new Error("Ação de imagem inválida.");
    await updateDb(spaceId, db => {
      if (readProfessionalMedia(db.publicProfile, db.profile.displayName).revision !== before.revision) throw new Error("As imagens mudaram em outra aba. Atualize a página antes de continuar.");
      db.publicProfile = { ...db.publicProfile, media: next, profilePhoto: "", galleryImages: [] };
    });
    return noStore(Response.json({ media: next }));
  } catch (error) { return noStore(errorResponse(error)); }
}
