import { notFound } from "next/navigation";
import { canUseSpace, readPlatform } from "../../../lib/platform";
import { readDb } from "../../../lib/store";
import { PublicAppointmentForm } from "../../../components/public-appointment-form";
import type { CSSProperties } from "react";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
async function findProfile(slug: string) {
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) return null;
  const platform = await readPlatform();
  for (const space of platform.spaces) { if (!canUseSpace(space)) continue; const db = await readDb(space.id); if (db.publicProfile.enabled && db.publicProfile.slug === slug) return db; }
  return null;
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params, db = await findProfile(slug);
  if (!db) return { title: "Perfil não encontrado | FisioApp", robots: { index: false, follow: false } };
  const page = db.publicProfile, location = db.locations.find(item => item.active && page.locationIds.includes(item.id));
  const title = `${db.profile.displayName || "Profissional de fisioterapia"}${location?.name ? ` — ${location.name}` : ""}`;
  const description = (page.headline || page.bio || "Conheça os serviços e solicite um atendimento.").slice(0, 160);
  return { title, description, alternates: { canonical: `/profissional/${slug}` }, robots: { index: page.allowIndexing, follow: page.allowIndexing }, openGraph: { type: "profile", locale: "pt_BR", url: `/profissional/${slug}`, siteName: "FisioApp Saúde", title, description }, twitter: { card: "summary", title, description } };
}
export default async function ProfessionalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params, db = await findProfile(slug); if (!db) notFound();
  const page = db.publicProfile, services = db.services.filter(item => item.active && page.serviceIds.includes(item.id)), locations = db.locations.filter(item => item.active && page.locationIds.includes(item.id));
  const whatsapp = page.whatsapp ? `https://wa.me/${page.whatsapp}` : "";
  const themes = { natural: ["#173d39", "#187765", "#e98b70", "#f6f4ef"], terracotta: ["#402c2a", "#a5543f", "#dc987e", "#fbf3ec"], lavender: ["#302a4a", "#7665aa", "#d39aa7", "#f7f4fb"], ocean: ["#173548", "#237b8e", "#ef9b75", "#f2f8f8"] } as const;
  const colors = themes[page.palette] || themes.natural, style = { "--profile-main": colors[0], "--profile-accent": colors[1], "--profile-highlight": colors[2], "--profile-bg": colors[3] } as CSSProperties;
  const structuredData = { "@context": "https://schema.org", "@type": "Person", name: db.profile.displayName, jobTitle: "Fisioterapeuta", description: page.headline || page.bio, url: `https://fisioappsaude.com/profissional/${slug}`, sameAs: page.instagram ? [`https://instagram.com/${page.instagram}`] : undefined, telephone: page.whatsapp || db.profile.phone || undefined, knowsAbout: services.map(item => item.name), workLocation: locations.map(item => ({ "@type": "Place", name: item.name, address: item.address })) };
  return <main className={`public-professional-page theme-${page.palette}`} style={style}><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} /><header className="public-profile-nav"><a href="https://fisioappsaude.com" className="public-profile-brand"><b>♥</b>fisio<span>app</span></a><a href="#solicitar">Solicitar atendimento</a></header><section className="public-profile-hero"><div><p className="eyebrow">PERFIL PROFISSIONAL</p><h1>{db.profile.displayName}</h1><h2>{page.headline || "Cuidado profissional para a sua jornada."}</h2><p>{page.bio || "Conheça os atendimentos e solicite um horário para conversar."}</p><div className="public-profile-actions"><a href="#solicitar">Quero solicitar atendimento</a>{whatsapp && <a className="outline" href={whatsapp} target="_blank" rel="noreferrer">Conversar pelo WhatsApp</a>}</div></div><aside>{page.profilePhoto ? <img src={page.profilePhoto} alt={`Foto de ${db.profile.displayName}`} /> : <span>{(db.profile.displayName || "F").slice(0, 2).toUpperCase()}</span>}<strong>{db.profile.displayName}</strong>{db.profile.registration && <small>{db.profile.registration}</small>}{page.instagram && <a href={`https://instagram.com/${page.instagram}`} target="_blank" rel="noreferrer">@{page.instagram}</a>}</aside></section>{page.galleryImages.length > 0 && <section className={`public-profile-gallery count-${page.galleryImages.length}`}><div><p className="eyebrow">MEU ESPAÇO</p><h2>Cuidado em cada detalhe</h2></div>{page.galleryImages.map((src, index) => <img key={index} src={src} alt={`Imagem profissional ${index + 1}`} />)}</section>}{services.length > 0 && <section className="public-profile-section"><p className="eyebrow">ATENDIMENTOS</p><h2>Como posso cuidar de você</h2><div className="public-service-grid">{services.map(item => <article key={item.id}><span>♡</span><h3>{item.name}</h3><p>Atendimento com duração aproximada de {item.duration} minutos.</p></article>)}</div></section>}{(page.education || locations.length > 0) && <section className="public-profile-details">{page.education && <div><p className="eyebrow">FORMAÇÃO</p><h2>Experiência profissional</h2><p>{page.education}</p></div>}{locations.length > 0 && <div><p className="eyebrow">ONDE ATENDO</p><h2>Locais de atendimento</h2>{locations.map(item => <article key={item.id}><strong>{item.name}</strong><span>{item.address}</span></article>)}</div>}</section>}<section className="public-request-section" id="solicitar"><div><p className="eyebrow">PRÓXIMO PASSO</p><h2>Solicite seu atendimento</h2><p>Conte brevemente o que você procura. O envio não confirma o agendamento; a profissional entrará em contato para combinar o melhor horário.</p></div><PublicAppointmentForm slug={slug} services={services} locations={locations} /></section><footer className="public-profile-footer">Perfil profissional criado com FisioApp Saúde · Cuidado que conecta</footer></main>;
}
