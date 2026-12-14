"use client";
import { useRef, useState, type ChangeEvent } from "react";
import { ProfessionalDisplay, ProfessionalGallery } from "./professional-display";
import { imageAlt, readProfessionalMedia, visibleImageStyle, type ImageKind, type ProfessionalImage, type ProfessionalMedia } from "../lib/professional-media";
import type { PublicProfessionalProfile } from "../lib/store";
import "../app/profissional/[slug]/professional.css";

function isHeic(file: File) {
  return ["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"].includes(file.type.toLowerCase()) || /\.(heic|heif)$/i.test(file.name);
}

async function browserImage(file: File) {
  if (!isHeic(file)) return file;
  try {
    const { default: heic2any } = await import("heic2any");
    const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: .9 });
    const blob = Array.isArray(converted) ? converted[0] : converted;
    if (!blob) throw new Error();
    return new File([blob], file.name.replace(/\.(heic|heif)$/i, ".jpg"), { type: "image/jpeg", lastModified: file.lastModified });
  } catch {
    throw new Error("Não conseguimos converter esta foto HEIC. Tente selecionar outra foto ou exportá-la como JPG.");
  }
}

const allowed = "image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,.heic,.heif";
type DraftImage = ProfessionalImage & { warning?: string };
type Draft = Omit<ProfessionalMedia, "cover" | "logo" | "gallery"> & { cover: DraftImage | null; logo: DraftImage | null; gallery: DraftImage[] };

async function prepare(file: File, kind: ImageKind, name: string, position = 0): Promise<DraftImage> {
  if ((!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) && !isHeic(file)) || file.size > 25_000_000) throw new Error("Use JPG, PNG, WebP, AVIF ou HEIC, com até 25 MB.");
  const decoded = await browserImage(file), url = URL.createObjectURL(decoded);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const w = image.naturalWidth, h = image.naturalHeight;
    if (!w || !h || w * h > 100_000_000) throw new Error("A imagem é grande demais para ser preparada neste aparelho.");
    const canvas = document.createElement("canvas"), context = canvas.getContext("2d");
    if (!context) throw new Error("Não foi possível preparar a imagem.");
    let warning = "";
    if (kind === "cover") {
      if (Math.min(w, h) < 480) warning = "A foto é pequena para o topo e pode ficar pixelada.";
      else {
        canvas.width = 128; canvas.height = 128;
        context.drawImage(image, 0, 0, 128, 128);
        const samples = context.getImageData(0, 0, 128, 128).data;
        const channel = (p: number) => .21 * samples[p * 4] + .72 * samples[p * 4 + 1] + .07 * samples[p * 4 + 2];
        let sum = 0, sumSquare = 0, count = 0;
        for (let y = 1; y < 127; y++) for (let x = 1; x < 127; x++) {
          const i = y * 128 + x, delta = 4 * channel(i) - channel(i - 1) - channel(i + 1) - channel(i - 128) - channel(i + 128);
          sum += delta; sumSquare += delta * delta; count++;
        }
        if (sumSquare / count - (sum / count) ** 2 < 38) warning = "Esta foto pode ficar pouco nítida no topo. Confira na prévia antes de publicar.";
      }
    }
    const maximum = kind === "cover" ? 1200 : kind === "logo" ? 384 : 960;
    for (const [size, quality] of [[maximum, .8], [maximum * .75, .72], [maximum * .58, .61], [maximum * .43, .49]]) {
      const ratio = Math.min(1, size / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * ratio)); canvas.height = Math.max(1, Math.round(h * ratio));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const src = canvas.toDataURL("image/webp", quality);
      if (src.length <= 420_000) return { id: crypto.randomUUID(), src, alt: imageAlt(kind, name, position), x: 50, y: 50, zoom: 1, warning };
    }
    throw new Error("Não foi possível reduzir a imagem. Tente uma foto menor.");
  } finally { URL.revokeObjectURL(url); }
}
function asView(item: DraftImage | null) {
  return item ? { ...item, url: item.src, mobile: item.mobile } : null;
}
const noticePrefix = "Não publique foto com paciente identificável sem autorização. Não envie documento, prontuário, tela com dados nem endereço residencial. Você é responsável pelas imagens que publica.";
export function ProfessionalMediaEditor({ profile, name, registration, services }: { profile: PublicProfessionalProfile; name: string; registration: string; services: { id: string; name: string }[] }) {
  const [published, setPublished] = useState<ProfessionalMedia>(() => readProfessionalMedia(profile, name));
  const [draft, setDraft] = useState<Draft>(() => readProfessionalMedia(profile, name));
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(""), [confirmed, setConfirmed] = useState(false);
  const preview = useRef<HTMLDialogElement>(null);
  const previewButton = useRef<HTMLButtonElement>(null);
  const changed = draft.cover !== published.cover || draft.logo !== published.logo || draft.gallery.length !== published.gallery.length || draft.gallery.some((item, i) => item !== published.gallery[i]);
  // Initial legacy image conversion returns a separate object; compare IDs and editable fields for drafts.
  const isDirty = changed && JSON.stringify(draft) !== JSON.stringify(published);
  const galleryAdds = draft.gallery.some(im => !published.gallery.some(pub => pub.id === im.id));
  const incompleteGallery = galleryAdds && draft.gallery.length < 3;
  async function patch(payload: Record<string, unknown>) {
    const response = await fetch("/api/public-profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, revision: published.revision }) });
    const result = await response.json();
    if (!response.ok || !result.media) throw new Error(result.error || "Não foi possível salvar as imagens.");
    return result.media as ProfessionalMedia;
  }
  async function choose(event: ChangeEvent<HTMLInputElement>, kind: ImageKind, replace?: number) {
    const files = [...(event.target.files || [])]; event.target.value = "";
    if (!files.length) return;
    setBusy(true); setNotice("");
    try {
      const room = kind !== "gallery" || replace !== undefined ? 1 : 6 - draft.gallery.length;
      const images: DraftImage[] = [];
      for (const [i, file] of files.slice(0, room).entries()) images.push(await prepare(file, kind, name, replace ?? draft.gallery.length + i));
      if (!images.length) return;
      setDraft(current => kind !== "gallery" ? { ...current, [kind]: images[0] } : { ...current, gallery: replace === undefined ? [...current.gallery, ...images].slice(0, 6) : current.gallery.map((im, i) => i === replace ? images[0] : im) });
      setNotice("Rascunho preparado. Nada foi publicado. Abra a prévia no celular para revisar.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível preparar a imagem."); }
    finally { setBusy(false); }
  }
  function modify(kind: ImageKind, index: number, fields: Partial<DraftImage>) {
    setDraft(d => kind === "gallery" ? { ...d, gallery: d.gallery.map((item, i) => i === index ? { ...item, ...fields } : item) } : { ...d, [kind]: d[kind] ? { ...d[kind], ...fields } : null });
  }
  function move(index: number, to: number) {
    if (to < 0 || to >= draft.gallery.length) return;
    setDraft(d => { const gallery = [...d.gallery]; const [item] = gallery.splice(index, 1); gallery.splice(to, 0, item); return { ...d, gallery }; });
  }
  async function remove(kind: ImageKind, item: DraftImage) {
    const pub = kind === "gallery" ? published.gallery.some(im => im.id === item.id) : published[kind]?.id === item.id;
    const without = (d: Draft) => kind === "gallery" ? { ...d, gallery: d.gallery.filter(candidate => candidate.id !== item.id) } : { ...d, [kind]: null };
    if (!pub) { setDraft(without); return; }
    if (!window.confirm("Remover esta imagem da página pública agora?")) return;
    setNotice(""); setBusy(true);
    try {
      const media = await patch({ action: "remove_media", id: item.id });
      setPublished(media); setDraft(d => ({ ...without(d), revision: media.revision }));
      setNotice("Imagem removida da página pública.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível remover."); }
    finally { setBusy(false); }
  }
  async function publish() {
    if (!confirmed || !isDirty || incompleteGallery || !preview.current?.open) return;
    setBusy(true); setNotice("");
    try {
      const saved = [published.cover, published.logo, ...published.gallery];
      const serialize = (im: DraftImage | null) => im ? { id: im.id, src: saved.some(old => old?.id === im.id && old.src === im.src) ? undefined : im.src, alt: im.alt, x: im.x, y: im.y, zoom: im.zoom || 1 } : null;
      const media = await patch({ action: "publish_media", confirmed: true, cover: serialize(draft.cover), logo: serialize(draft.logo), gallery: draft.gallery.map(serialize) });
      setPublished(media); setDraft(media); preview.current.close();
      setNotice("Imagens publicadas.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível publicar."); }
    finally { setBusy(false); }
  }
  const galleryView = draft.gallery.flatMap(im => { const v = asView(im); return v ? [v] : []; });
  return <section className="professional-media-workbench" aria-labelledby="media-title">
    <h3 id="media-title">Imagens da página profissional</h3><p>{noticePrefix}</p>
    <fieldset disabled={busy}>
      <div className="professional-media-controls">
        {(["cover", "logo"] as const).map(kind => {
          const image = draft[kind], cover = kind === "cover", title = cover ? "Foto principal" : "Logo (opcional)";
          return <div key={kind}><h4>{title}</h4>
            {image && <div className={cover ? "pv-edit-arch" : "pv-edit-logo"}><img src={image.src} alt={image.alt} style={cover ? visibleImageStyle(image) : undefined} /></div>}
            <label>{image ? `Trocar ${cover ? "foto" : "logo"}` : `Enviar ${cover ? "foto" : "logo"}`}<input type="file" accept={allowed} onChange={event => choose(event, kind)} /></label>
            {image && <><label>Texto alternativo {cover ? "da foto principal" : "do logo"}<input value={image.alt} maxLength={180} onChange={e => modify(kind, 0, { alt: e.target.value })} /></label>
              {cover && <><label>Enquadramento horizontal<input type="range" min={0} max={100} value={image.x} onChange={e => modify(kind, 0, { x: +e.target.value })} /></label><label>Enquadramento vertical<input type="range" min={0} max={100} value={image.y} onChange={e => modify(kind, 0, { y: +e.target.value })} /></label><label>Zoom<input type="range" min={1} max={1.8} step={.02} value={image.zoom || 1} onChange={e => modify(kind, 0, { zoom: +e.target.value })} /></label>{image.warning && <p role="status">{image.warning}</p>}</>}
              <button type="button" onClick={() => remove(kind, image)}>{cover ? "Remover foto" : "Remover logo"}</button>
              {published[kind] && image.id !== published[kind]?.id && <button type="button" onClick={() => remove(kind, published[kind]!)}>Remover também a imagem publicada</button>}
            </>}
          </div>;
        })}
      </div>
      <h4>Galeria do espaço e da equipe</h4><p>Escolha de 3 a 6 imagens. Você pode mudar a ordem antes de publicar.</p>
      {draft.gallery.length < 6 && <label>Adicionar fotos à galeria<input type="file" accept={allowed} multiple onChange={event => choose(event, "gallery")} /></label>}
      <ol className="professional-media-thumbs">{draft.gallery.map((item, i) => <li key={item.id}>
        <img src={item.src} alt={item.alt} /><label>Texto alternativo da foto {i + 1}<input value={item.alt} maxLength={180} onChange={e => modify("gallery", i, { alt: e.target.value })} /></label>
        <label>Trocar foto {i + 1}<input type="file" accept={allowed} onChange={event => choose(event, "gallery", i)} /></label>
        <div><button type="button" aria-label={`Mover foto ${i + 1} para cima`} disabled={!i} onClick={() => move(i, i - 1)}>Subir</button><button type="button" aria-label={`Mover foto ${i + 1} para baixo`} disabled={i === draft.gallery.length - 1} onClick={() => move(i, i + 1)}>Descer</button><button type="button" onClick={() => remove("gallery", item)}>Remover</button></div>
      </li>)}</ol>
      {published.gallery.filter(item => !draft.gallery.some(im => im.id === item.id)).map(item => <button type="button" key={item.id} onClick={() => remove("gallery", item)}>Remover agora da página: {item.alt}</button>)}
      <button ref={previewButton} type="button" className="primary" onClick={() => { setConfirmed(false); preview.current?.showModal(); }}>Ver prévia no celular</button>
      {isDirty && <button type="button" className="secondary" onClick={() => { setDraft(published); setNotice("Rascunho descartado."); }}>Descartar rascunho</button>}
    </fieldset>
    {notice && <p role="status">{notice}</p>}
    <dialog className="professional-media-preview" ref={preview} aria-labelledby="profile-preview-title" onClose={() => previewButton.current?.focus()} onCancel={event => { if (busy) event.preventDefault(); }}>
      <header><h3 id="profile-preview-title">Prévia da página no celular</h3><button type="button" disabled={busy} onClick={() => preview.current?.close()}>Fechar</button></header>
      <div className="professional-vitrine pv-preview-phone"><ProfessionalDisplay preview name={name} registration={registration} specialty={profile.specialty} city={profile.city} headline={profile.headline} services={services} media={{ cover: asView(draft.cover), logo: asView(draft.logo), gallery: galleryView }} />
        {profile.bio && <section className="pv-section"><div className="pv-wrap"><h2>Sobre</h2><p className="pv-preserve">{profile.bio}</p></div></section>}<ProfessionalGallery preview images={galleryView} />
      </div>
      {draft.cover?.warning && <p>{draft.cover.warning}</p>}
      {incompleteGallery && <p>Adicione pelo menos três fotos para publicar uma galeria nova.</p>}
      {notice && <p role="status">{notice}</p>}
      <label className="pv-consent"><input type="checkbox" disabled={busy} checked={confirmed} onChange={e => setConfirmed(e.target.checked)} /> Revisei o enquadramento, tenho autorização para publicar as imagens e não incluí dados de pacientes.</label>
      <button type="button" className="primary" disabled={busy || !confirmed || !isDirty || incompleteGallery} onClick={publish}>{busy ? "Publicando…" : "Publicar imagens"}</button>
    </dialog>
  </section>;
}
