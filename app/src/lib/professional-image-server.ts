import { createHash } from "node:crypto";
import sharp from "sharp";
import { imageAlt, mobileWidths, photoId, rasterData, type ImageKind, type ProfessionalImage } from "./professional-media";

export function rasterBytes(value: string) {
  if (typeof value !== "string" || value.length > 720_000 || !rasterData.test(value)) throw new Error("Imagem inválida ou muito grande.");
  return Buffer.from(value.split(",")[1], "base64");
}
export async function renderImage(value: string, width: number) {
  return sharp(rasterBytes(value), { limitInputPixels: 8_000_000, failOn: "error" }).rotate()
    .resize({ width, height: width, fit: "inside", withoutEnlargement: true }).webp({ quality: 77 }).toBuffer();
}
export async function normalizeProfessionalImage(raw: unknown, kind: ImageKind, name: string, idx = 0, previous?: ProfessionalImage): Promise<ProfessionalImage> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Imagem inválida.");
  const input = raw as Record<string, unknown>;
  const payload = typeof input.src === "string" ? input.src : input.id === previous?.id ? previous?.src || "" : "";
  const clamp = (v: unknown, lo: number, hi: number, fallback: number) => typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  const fields = { alt: (typeof input.alt === "string" ? input.alt.trim().slice(0, 180) : "") || imageAlt(kind, name, idx), x: clamp(input.x, 0, 100, 50), y: clamp(input.y, 0, 100, 50), zoom: clamp(input.zoom, 1, 1.8, 1) };
  if (previous?.mobile && input.id === previous.id && payload === previous.src) return { ...previous, ...fields };
  const id = createHash("sha256").update(kind).update(":").update(String(input.id)).update(":").update(payload).digest("hex").slice(0, 36);
  const [image, mobile] = await Promise.all([renderImage(payload, kind === "logo" ? 384 : kind === "cover" ? 1200 : 960), renderImage(payload, mobileWidths[kind])]);
  const data = (buf: Buffer) => `data:image/webp;base64,${buf.toString("base64")}`;
  return { id, src: data(image), mobile: data(mobile), ...fields };
}
export function validMediaId(id: unknown): id is string {
  return typeof id === "string" && photoId.test(id);
}
