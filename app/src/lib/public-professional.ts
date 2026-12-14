import { cache } from "react";
import { canUseSpace, hasActiveModuleLicense, readPlatform } from "./platform";
import { readDb } from "./store";
import { publicMediaUrl, readProfessionalMedia, type ProfessionalImage } from "./professional-media";
export const findProfessional = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) return null;
  const platform = await readPlatform();
  for (const space of platform.spaces) {
    if (!canUseSpace(space)) continue;
    const db = await readDb(space.id);
    if (db.publicProfile.enabled && db.publicProfile.slug === slug) return { space, db };
  }
  return null;
});
type Professional = NonNullable<Awaited<ReturnType<typeof findProfessional>>>;
export function publicProfessional(found: Professional, slug: string) {
  const { db, space } = found, page = db.publicProfile, name = db.profile.displayName;
  const media = readProfessionalMedia(page, name);
  function visible(image: ProfessionalImage | null) {
    return image && { id: image.id, url: publicMediaUrl(slug, image.id), mobile: publicMediaUrl(slug, image.id, true), alt: image.alt, x: image.x, y: image.y, zoom: image.zoom };
  }
  return {
    name, registration: db.profile.registration, specialty: page.specialty || "", city: page.city || "", headline: page.headline,
    bio: page.bio, education: page.education, whatsapp: /^\d{10,15}$/.test(page.whatsapp) ? page.whatsapp : "",
    instagram: /^[a-zA-Z0-9._]{1,100}$/.test(page.instagram) ? page.instagram : "",
    homeCare: page.offersHomeCare === true && hasActiveModuleLicense(space, "home_care"),
    services: db.services.filter(s => s.active && page.serviceIds.includes(s.id)).map(({ id, name, duration }) => ({ id, name, duration })),
    locations: db.locations.filter(s => s.active && page.locationIds.includes(s.id)).map(({ id, name, address }) => ({ id, name, address })),
    media: { cover: visible(media.cover), logo: visible(media.logo), gallery: media.gallery.flatMap(im => { const item = visible(im); return item ? [item] : []; }) },
  };
}
