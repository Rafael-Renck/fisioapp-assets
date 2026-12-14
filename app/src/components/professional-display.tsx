"use client";
import { useRef, useState } from "react";
import { visibleImageStyle } from "../lib/professional-media";

export type VitrineImage = { id: string; url: string; mobile?: string; alt: string; x: number; y: number; zoom?: number };
type Display = {
  name: string; registration?: string; specialty?: string; city?: string; headline?: string; instagram?: string;
  homeCare?: boolean; whatsappUrl?: string; services: { id: string; name: string }[];
  media: { cover: VitrineImage | null; logo: VitrineImage | null; gallery: VitrineImage[] };
  preview?: boolean;
};

function imageSet(im: VitrineImage) { return im.mobile && im.mobile !== im.url ? im.mobile + " 640w, " + im.url + " 1200w" : undefined; }
export function ProfessionalDisplay(d: Display) {
  const name = d.name || "Perfil profissional", words = name.trim().split(/\s+/), last = words.at(-1) || "", outline = words.length > 1 && last.length <= 13 && name.length <= 60;
  const initials = (words.length > 1 ? [words[0], last].map(w => Array.from(w)[0]).join("") : Array.from(words[0] || "").slice(0, 2).join("")).toUpperCase();
  return <section className="pv-hero">
    <div className="pv-wrap pv-hero-inner">
      <div className="pv-lead">
        {d.media.logo && <img className="pv-logo" src={d.media.logo.url} alt={d.media.logo.alt} width={76} height={56} decoding="async" />}
        <h1>{outline ? <>{words.slice(0, -1).join(" ")} <em>{last}</em></> : name}</h1>
        {(d.specialty || d.city) && <p className="pv-identity">{[d.specialty, d.city].filter(Boolean).join(" · ")}</p>}
        {d.headline && <p className="pv-headline">{d.headline}</p>}
        {d.registration && <p className="pv-registration">{d.registration}</p>}
        <div className="pv-hero-actions">{d.preview ? <span className="pv-primary">Agendar</span> : <a className="pv-primary" href="#solicitar">Agendar</a>}
          {d.whatsappUrl && !d.preview && <a className="pv-secondary" href={d.whatsappUrl} target="_blank" rel="noreferrer">WhatsApp</a>}
          {d.instagram && !d.preview && <a className="pv-instagram" href={`https://instagram.com/${d.instagram}`} target="_blank" rel="noreferrer">@{d.instagram}</a>}
        </div>
      </div>
      <div className="pv-photo">
        <div className="pv-arch">{d.media.cover ? <img src={d.media.cover.url} srcSet={imageSet(d.media.cover)} sizes="(max-width: 700px) 90vw, 460px" fetchPriority="high" decoding="async" alt={d.media.cover.alt} style={visibleImageStyle(d.media.cover)} /> : <span aria-hidden="true">{initials}</span>}</div>
        {(d.homeCare || d.services.length > 0 || d.city) && <ul className="pv-badges">{d.homeCare && <li>Atendimento domiciliar</li>}{d.services.slice(0, d.homeCare ? 1 : 2).map(s => <li key={s.id}>{s.name}</li>)}{d.city && <li>{d.city}</li>}</ul>}
      </div>
    </div>
  </section>;
}
export function ProfessionalGallery({ images, preview = false }: { images: VitrineImage[]; preview?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null), trigger = useRef<HTMLButtonElement | null>(null);
  const [selected, select] = useState<VitrineImage | null>(null);
  if (!images.length) return null;
  return <section className="pv-section pv-gallery" aria-labelledby="pv-gallery">
    <div className="pv-wrap"><p className="pv-kicker">FOTOS</p><h2 id="pv-gallery">Espaço e equipe</h2><ul className="pv-gallery-grid">
      {images.map((item, index) => <li key={item.id}>{preview ? <img src={item.mobile || item.url} alt={item.alt} loading="lazy" /> :
        <button type="button" aria-label={`Ampliar foto ${index + 1}: ${item.alt}`} onClick={event => { trigger.current = event.currentTarget; select(item); dialog.current?.showModal(); }}><img src={item.mobile || item.url} alt={item.alt} loading="lazy" decoding="async" /></button>}</li>)}
    </ul></div>
    {!preview && <dialog className="pv-dialog" aria-label="Foto ampliada" ref={dialog} onClose={() => { select(null); trigger.current?.focus(); }} onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div><button type="button" autoFocus onClick={() => dialog.current?.close()}>Fechar foto</button>{selected && <img src={selected.url} alt={selected.alt} />}</div>
    </dialog>}
  </section>;
}
