import { ImageResponse } from "next/og";
import sharp from "sharp";
import { findProfessional } from "../../../../../lib/public-professional";
import { readProfessionalMedia } from "../../../../../lib/professional-media";
import { rasterBytes } from "../../../../../lib/professional-image-server";
export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const headers = { "Cache-Control": "no-store" };
  const found = await findProfessional((await params).slug);
  if (!found) return new Response(null, { status: 404, headers });
  const { db } = found, name = db.profile.displayName.trim() || "Perfil profissional";
  const cover = readProfessionalMedia(db.publicProfile, name).cover;
  let image = "";
  if (cover) {
    try {
      const { data, info } = await sharp(rasterBytes(cover.src), { limitInputPixels: 8_000_000 }).rotate()
        .resize(640, 640, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 76 }).toBuffer({ resolveWithObject: true });
      const zoom = Math.min(1.8, Math.max(1, cover.zoom || 1));
      const width = Math.max(1, Math.floor(Math.min(info.width, info.height * .94) / zoom));
      const height = Math.max(1, Math.floor(width / .94));
      const photo = await sharp(data).extract({ left: Math.max(0, Math.min(info.width - width, Math.round((info.width - width) * cover.x / 100))), top: Math.max(0, Math.min(info.height - height, Math.round((info.height - height) * cover.y / 100))), width, height }).resize(458, 489).jpeg({ quality: 83 }).toBuffer();
      image = `data:image/jpeg;base64,${photo.toString("base64")}`;
    } catch { /* Use the initials rather than a stock image. */ }
  }
  const initials = name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  const title = name.slice(0, 120), fontSize = title.length > 62 ? 41 : title.length > 34 ? 49 : 66;
  return new ImageResponse(
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "#123c35", color: "#fbf6ec", width: "100%", height: "100%", padding: 64 }}>
      <div style={{ display: "flex", flexDirection: "column", width: 530, justifyContent: "center", gap: 28 }}>
        <span style={{ color: "#ffc4aa", fontSize: 22 }}>AGENDAMENTO ONLINE</span>
        <span style={{ fontSize, fontWeight: 700, lineHeight: 1.08, wordBreak: "break-word" }}>{title}</span>
        {db.publicProfile.specialty && <span style={{ color: "#ffeee1", fontSize: 28 }}>{db.publicProfile.specialty.slice(0, 100)}</span>}
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 458, height: 489, borderRadius: "230px 230px 26px 26px", overflow: "hidden", background: "#f5b396", color: "#123c35", fontSize: 140 }}>
        {image ? <img src={image} alt="" width={458} height={489} /> : initials}
      </div>
    </div>, { width: 1200, height: 630, headers },
  );
}
