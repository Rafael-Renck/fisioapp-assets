/** Only optimized media from the published profile may be rendered publicly. */
export type ProfessionalImage = { id: string; src: string; mobile?: string; alt: string; x: number; y: number; zoom?: number };
export type ProfessionalMedia = { revision: number; cover: ProfessionalImage | null; logo: ProfessionalImage | null; gallery: ProfessionalImage[] };
export type ImageKind = "cover" | "logo" | "gallery";
type Legacy = { profilePhoto: string; galleryImages: string[]; media?: ProfessionalMedia };
export const photoId = /^[a-zA-Z0-9-]{1,64}$/;
export const rasterData = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;
export const mobileWidths = { cover: 640, logo: 192, gallery: 480 } as const;
export function imageAlt(kind: ImageKind, name: string, index = 0) {
  const who = name.trim() || "perfil profissional";
  if (kind === "cover") return `Foto principal de ${who}`;
  if (kind === "logo") return `Marca de ${who}`;
  return `Imagem ${index + 1} do espaço ou da equipe de ${who}`;
}
export function readProfessionalMedia(profile: Legacy, name: string): ProfessionalMedia {
  if (profile.media) return profile.media;
  const fromLegacy = (src: string, kind: ImageKind, i = 0): ProfessionalImage | null =>
    typeof src === "string" && src.length <= 720_000 && rasterData.test(src) ?
      { id: `legacy-${kind}-${i}`, src, alt: imageAlt(kind, name, i), x: 50, y: 50, zoom: 1 } : null;
  return { revision: 0, cover: fromLegacy(profile.profilePhoto, "cover"), logo: null, gallery: (profile.galleryImages || []).slice(0, 6).map((src, i) => fromLegacy(src, "gallery", i)).filter((item): item is ProfessionalImage => !!item) };
}
export function publicMediaUrl(slug: string, id: string, small = false) {
  return `/api/public-professional/${encodeURIComponent(slug)}/media/${encodeURIComponent(id)}${small ? "?size=mobile" : ""}`;
}
export function visibleImageStyle(image: Pick<ProfessionalImage, "x" | "y" | "zoom">) {
  const position = `${image.x}% ${image.y}%`;
  return { objectPosition: position, transformOrigin: position, transform: `scale(${image.zoom || 1})` };
}
