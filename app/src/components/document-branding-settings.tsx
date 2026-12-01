"use client";

import { useState, type ChangeEvent } from "react";
import type { Profile } from "../lib/store";

async function prepareLogo(file: File) {
  if (!file.type.startsWith("image/") || file.size > 10_000_000) throw new Error("Escolha uma imagem JPG, PNG ou WebP de até 10 MB.");
  const source = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("Não foi possível ler a imagem.")); reader.readAsDataURL(file); });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => { const element = new Image(); element.onload = () => resolve(element); element.onerror = () => reject(new Error("Não foi possível abrir a imagem.")); element.src = source; });
  const ratio = Math.min(1, 900 / Math.max(image.width, image.height)), canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * ratio)); canvas.height = Math.max(1, Math.round(image.height * ratio));
  const context = canvas.getContext("2d"); if (!context) throw new Error("Não foi possível preparar a marca.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const result = canvas.toDataURL("image/webp", .82);
  if (result.length > 700_000) throw new Error("A marca ainda ficou muito grande. Use uma imagem mais simples.");
  return result;
}

export function DocumentBrandingSettings({ profile, onSave }: { profile: Profile; onSave: (body: Record<string, unknown>, message: string) => Promise<boolean> }) {
  const [logo, setLogo] = useState(profile.documentLogo || ""), [accent, setAccent] = useState(profile.documentAccent || "#206f5f"), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  async function choose(event: ChangeEvent<HTMLInputElement>) { try { const file = event.target.files?.[0]; if (file) { setNotice("Preparando sua marca…"); setLogo(await prepareLogo(file)); setNotice("Marca pronta para salvar."); } } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível preparar a marca."); } event.target.value = ""; }
  async function save() { setBusy(true); const ok = await onSave({ action: "document_branding", documentLogo: logo, documentAccent: accent }, "Identidade dos documentos salva."); setBusy(false); if (ok) setNotice("A identidade será usada nos próximos PDFs."); }
  return <div className="document-branding-settings"><div className="document-branding-editor"><div className="document-logo-preview">{logo ? <img src={logo} alt="Marca profissional" /> : <span>Sua marca</span>}</div><div><label className="secondary">{logo ? "Trocar marca" : "Enviar marca"}<input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={choose} /></label>{logo && <button type="button" className="text-button" onClick={() => setLogo("")}>Remover</button>}<p className="muted">Use uma imagem com fundo transparente para um resultado mais elegante.</p></div></div><label className="document-accent">Cor dos documentos <input type="color" value={accent} onChange={event => setAccent(event.target.value)} /><span>{accent.toUpperCase()}</span></label>{notice && <p className="muted" role="status">{notice}</p>}<button type="button" className="primary" disabled={busy} onClick={() => void save()}>{busy ? "Salvando…" : "Salvar identidade dos PDFs"}</button></div>;
}
