"use client";
import { useCallback, useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent } from "react";
import type { Location, Profile, PublicProfessionalProfile, Service } from "../lib/store";

type Data = { profile: PublicProfessionalProfile; professional: Profile; services: Service[]; locations: Location[]; requests: number };
const palettes = [
  { id: "natural", name: "Natural", colors: ["#173d39", "#187765", "#e98b70", "#f6f4ef"] },
  { id: "terracotta", name: "Terracota", colors: ["#402c2a", "#a5543f", "#dc987e", "#fbf3ec"] },
  { id: "lavender", name: "Lavanda", colors: ["#302a4a", "#7665aa", "#d39aa7", "#f7f4fb"] },
  { id: "ocean", name: "Oceano", colors: ["#173548", "#237b8e", "#ef9b75", "#f2f8f8"] },
] as const;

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

async function compress(file: File, square = false) {
  if ((!file.type.startsWith("image/") && !isHeic(file)) || file.size > 25_000_000) throw new Error("Escolha uma foto de até 25 MB.");
  file = await browserImage(file);
  const source = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("Não foi possível ler a imagem.")); reader.readAsDataURL(file); });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => { const element = new Image(); element.onload = () => resolve(element); element.onerror = () => reject(new Error("Não conseguimos abrir esta foto. Tente usar uma imagem JPG ou PNG.")); element.src = source; });
  const sourceSize = Math.min(image.width, image.height), longest = Math.max(image.width, image.height);
  for (const [maximum, quality] of [[square ? 720 : 1600, .82], [square ? 600 : 1200, .72], [square ? 480 : 900, .62], [square ? 360 : 700, .5]] as const) {
    const ratio = square ? 1 : Math.min(1, maximum / longest), width = square ? Math.min(maximum, sourceSize) : Math.max(1, Math.round(image.width * ratio)), height = square ? width : Math.max(1, Math.round(image.height * ratio));
    const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
    const context = canvas.getContext("2d"); if (!context) throw new Error("Não foi possível preparar a foto.");
    if (square) context.drawImage(image, (image.width - sourceSize) / 2, (image.height - sourceSize) / 2, sourceSize, sourceSize, 0, 0, width, height);
    else context.drawImage(image, 0, 0, width, height);
    const result = canvas.toDataURL("image/webp", quality);
    if (result.length <= 700_000) return result;
  }
  throw new Error("Não foi possível reduzir esta foto automaticamente. Tente enviar uma versão em JPG ou PNG.");
}

export function ProfessionalPageSettings() {
  const [data, setData] = useState<Data | null>(null), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false), [preview, setPreview] = useState(false);
  const [photo, setPhoto] = useState(""), [gallery, setGallery] = useState<string[]>([]), [palette, setPalette] = useState<PublicProfessionalProfile["palette"]>("natural");
  const formRef = useRef<HTMLFormElement>(null);
  const load = useCallback(async () => { const response = await fetch("/api/public-profile", { cache: "no-store" }), result = await response.json(); if (!response.ok) throw new Error(result.error); setData(result); setPhoto(result.profile.profilePhoto || ""); setGallery(result.profile.galleryImages || []); setPalette(result.profile.palette || "natural"); }, []);
  useEffect(() => { load().catch(error => setNotice(error.message)); }, [load]);
  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) { try { setNotice("Preparando foto…"); if (event.target.files?.[0]) setPhoto(await compress(event.target.files[0], true)); setNotice("Foto pronta. Clique em salvar para publicar."); } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível preparar a foto."); } event.target.value = ""; }
  async function chooseGallery(event: ChangeEvent<HTMLInputElement>) { try { setNotice("Preparando imagens…"); const files = Array.from(event.target.files || []).slice(0, Math.max(0, 4 - gallery.length)); if (files.length) { const images: string[] = []; for (const file of files) images.push(await compress(file)); setGallery(current => [...current, ...images].slice(0, 4)); } setNotice(`${files.length} ${files.length === 1 ? "imagem pronta" : "imagens prontas"}. Clique em salvar para publicar.`); } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível preparar uma das fotos."); } event.target.value = ""; }
  async function saveMedia(action: "set_photo" | "clear_gallery" | "add_gallery_image", image = "") { const response = await fetch("/api/public-profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, image }) }), result = await response.json(); if (!response.ok) throw new Error(result.error || "Não foi possível salvar uma das imagens."); }
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); setBusy(true); setNotice(""); try { const response = await fetch("/api/public-profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: form.get("enabled") === "on", allowIndexing: form.get("allowIndexing") === "on", slug: form.get("slug"), headline: form.get("headline"), bio: form.get("bio"), education: form.get("education"), whatsapp: form.get("whatsapp"), instagram: form.get("instagram"), serviceIds: form.getAll("serviceIds"), locationIds: form.getAll("locationIds"), palette }) }), result = await response.json(); if (!response.ok) throw new Error(result.error); await saveMedia("set_photo", photo); await saveMedia("clear_gallery"); for (const item of gallery) await saveMedia("add_gallery_image", item); await load(); setNotice("Página profissional e imagens salvas."); } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível salvar."); } finally { setBusy(false); } }
  if (!data) return <p className="muted">{notice || "Carregando página profissional…"}</p>;
  const publicUrl = data.profile.slug ? `/profissional/${data.profile.slug}` : "", activePalette = palettes.find(item => item.id === palette) || palettes[0];
  return <>
    <form ref={formRef} className="settings-form professional-page-settings" onSubmit={submit} key={data.profile.slug}>
      <div className="professional-page-state"><div className="professional-publish-options"><label className="check-row"><input name="enabled" type="checkbox" defaultChecked={data.profile.enabled} /> Publicar minha página profissional</label><label className="check-row"><input name="allowIndexing" type="checkbox" defaultChecked={data.profile.allowIndexing} /> Permitir que minha página apareça no Google</label><small>A indexação pode levar alguns dias e depende dos mecanismos de busca.</small></div><div className="professional-page-links"><button type="button" className="secondary" onClick={() => setPreview(true)}>Visualizar prévia</button>{data.profile.enabled && publicUrl && <a href={publicUrl} target="_blank" rel="noreferrer">Abrir página pública</a>}</div></div>
      <section className="professional-media-editor"><div><h3>Foto profissional</h3><p className="muted">Use uma foto clara e centralizada. JPG, PNG, WebP e fotos HEIC do iPhone são ajustadas automaticamente.</p><div className="professional-avatar-editor">{photo ? <img src={photo} alt="Foto profissional" /> : <span>{(data.professional.displayName || "F").slice(0, 2).toUpperCase()}</span>}<label className="secondary">{photo ? "Trocar foto" : "Adicionar foto"}<input hidden type="file" accept="image/*,.heic,.heif" onChange={choosePhoto} /></label>{photo && <button type="button" className="text-button" onClick={() => setPhoto("")}>Remover</button>}</div></div><div><h3>Galeria</h3><p className="muted">Até 4 imagens. Fotos grandes e imagens do iPhone são preparadas sem você precisar editar.</p><div className="professional-gallery-editor">{gallery.map((src, index) => <div key={index}><img src={src} alt={`Imagem ${index + 1}`} /><button type="button" aria-label={`Remover imagem ${index + 1}`} onClick={() => setGallery(items => items.filter((_, itemIndex) => itemIndex !== index))}>×</button></div>)}{gallery.length < 4 && <label className="professional-gallery-add"><span>＋</span>Adicionar<input hidden multiple type="file" accept="image/*,.heic,.heif" onChange={chooseGallery} /></label>}</div></div></section>
      <fieldset><legend>Identidade visual</legend><div className="palette-options">{palettes.map(item => <button type="button" key={item.id} className={palette === item.id ? "selected" : ""} onClick={() => setPalette(item.id)}><span className="palette-swatches">{item.colors.map(color => <i key={color} style={{ background: color }} />)}</span><strong>{item.name}</strong>{palette === item.id && <small>Selecionada</small>}</button>)}</div></fieldset>
      <div className="settings-form-grid"><label>Endereço público<div className="slug-input"><span>/profissional/</span><input name="slug" required maxLength={60} defaultValue={data.profile.slug} placeholder="ana-fisiopelvica" /></div></label><label>Chamada principal<input name="headline" maxLength={140} defaultValue={data.profile.headline} placeholder="Cuidado especializado em cada fase da mulher" /></label><label className="settings-wide-field">Apresentação<textarea name="bio" rows={5} maxLength={1200} defaultValue={data.profile.bio} placeholder="Conte sobre sua atuação, experiência e forma de cuidar." /></label><label className="settings-wide-field">Formação e especialidades<textarea name="education" rows={3} maxLength={600} defaultValue={data.profile.education} placeholder="Formação, pós-graduações e áreas de atuação." /></label><label>WhatsApp<input name="whatsapp" inputMode="numeric" maxLength={30} defaultValue={data.profile.whatsapp || data.professional.phone} placeholder="5581999999999" /></label><label>Instagram<input name="instagram" maxLength={100} defaultValue={data.profile.instagram} placeholder="seuusuario" /></label></div>
      <fieldset><legend>Serviços exibidos</legend><div className="public-options">{data.services.length ? data.services.map(item => <label className="check-row" key={item.id}><input name="serviceIds" value={item.id} type="checkbox" defaultChecked={data.profile.serviceIds.includes(item.id)} /> {item.name}</label>) : <p className="muted">Cadastre tipos de atendimento para exibi-los aqui.</p>}</div></fieldset>
      <fieldset><legend>Locais exibidos</legend><div className="public-options">{data.locations.length ? data.locations.map(item => <label className="check-row" key={item.id}><input name="locationIds" value={item.id} type="checkbox" defaultChecked={data.profile.locationIds.includes(item.id)} /> {item.name}</label>) : <p className="muted">Cadastre locais de atendimento para exibi-los aqui.</p>}</div></fieldset>
      {notice && <p role="status" className="success-message">{notice}</p>}<button className="primary" disabled={busy}>{busy ? "Salvando…" : "Salvar página profissional"}</button>
    </form>
    {preview && <Preview data={data} form={formRef.current} photo={photo} gallery={gallery} palette={palette} colors={activePalette.colors} close={() => setPreview(false)} />}
  </>;
}

function Preview({ data, form, photo, gallery, palette, colors, close }: { data: Data; form: HTMLFormElement | null; photo: string; gallery: string[]; palette: string; colors: readonly string[]; close: () => void }) {
  const values = form ? new FormData(form) : null, headline = String(values?.get("headline") || "Cuidado profissional para a sua jornada."), bio = String(values?.get("bio") || "Conheça os atendimentos e solicite um horário para conversar.");
  const style = { "--preview-main": colors[0], "--preview-accent": colors[1], "--preview-highlight": colors[2], "--preview-bg": colors[3] } as CSSProperties;
  return <div className="professional-preview-backdrop" role="dialog" aria-modal="true"><div className={`professional-preview palette-${palette}`} style={style}><header><strong>Prévia da página</strong><button type="button" onClick={close} aria-label="Fechar prévia">×</button></header><main><div><p>PERFIL PROFISSIONAL</p><h2>{data.professional.displayName || "Seu nome profissional"}</h2><h3>{headline}</h3><span>{bio}</span><button type="button">Solicitar atendimento</button></div><aside>{photo ? <img src={photo} alt="Foto profissional" /> : <b>{(data.professional.displayName || "F").slice(0, 2).toUpperCase()}</b>}</aside></main>{gallery.length > 0 && <section>{gallery.map((src, index) => <img src={src} key={index} alt={`Galeria ${index + 1}`} />)}</section>}</div></div>;
}
