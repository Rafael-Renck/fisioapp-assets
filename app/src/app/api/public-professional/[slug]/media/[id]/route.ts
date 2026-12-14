import { findProfessional } from "../../../../../../lib/public-professional";
import { mobileWidths, readProfessionalMedia } from "../../../../../../lib/professional-media";
import { rasterBytes, renderImage, validMediaId } from "../../../../../../lib/professional-image-server";
export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
export async function GET(request: Request, { params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  if (!validMediaId(id)) return new Response(null, { status: 404, headers });
  const found = await findProfessional(slug);
  if (!found) return new Response(null, { status: 404, headers });
  const media = readProfessionalMedia(found.db.publicProfile, found.db.profile.displayName);
  const kind = media.cover?.id === id ? "cover" : media.logo?.id === id ? "logo" : "gallery";
  const image = kind === "cover" ? media.cover : kind === "logo" ? media.logo : media.gallery.find(item => item.id === id);
  if (!image) return new Response(null, { status: 404, headers });
  try {
    const small = new URL(request.url).searchParams.get("size") === "mobile";
    const bytes = image.mobile ? rasterBytes(small ? image.mobile : image.src) : await renderImage(image.src, small ? mobileWidths[kind] : kind === "cover" ? 1200 : 960);
    return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/webp" } });
  } catch {
    return new Response(null, { status: 404, headers });
  }
}
