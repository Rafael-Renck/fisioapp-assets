import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { findProfessional, publicProfessional } from "../../../lib/public-professional";
import { ProfessionalDisplay, ProfessionalGallery } from "../../../components/professional-display";
import { PublicAppointmentForm } from "../../../components/public-appointment-form";
import "./professional.css";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const origin = "https://app.fisioappsaude.com";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params, found = await findProfessional(slug);
  if (!found) return { title: "Perfil não encontrado | FisioApp", robots: { index: false, follow: false } };
  const d = publicProfessional(found, slug), page = found.db.publicProfile;
  const title = [d.name || "Perfil profissional", d.specialty || d.services[0]?.name || d.headline, d.city].filter(Boolean).join(" | ").slice(0, 180);
  const description = (d.headline || d.bio || "Conheça os atendimentos e solicite um horário.").slice(0, 160);
  const url = `${origin}/profissional/${slug}`, image = `${origin}/api/public-professional/${slug}/share`;
  return {
    title, description, alternates: { canonical: url }, robots: { index: page.allowIndexing, follow: page.allowIndexing },
    openGraph: { type: "profile", locale: "pt_BR", url, title, description, images: [{ url: image, width: 1200, height: 630, alt: d.name || "Perfil profissional" }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function ProfessionalPage({ params }: Props) {
  const { slug } = await params, found = await findProfessional(slug);
  if (!found) notFound();
  const d = publicProfessional(found, slug);
  const whatsapp = d.whatsapp ? `https://wa.me/${d.whatsapp}` : "";
  const structuredData = {
    "@context": "https://schema.org", "@type": found.space.operationType === "consultorio" ? "Person" : "Organization",
    name: d.name, description: d.headline || d.bio, url: `${origin}/profissional/${slug}`,
    telephone: d.whatsapp || undefined, sameAs: d.instagram ? [`https://instagram.com/${d.instagram}`] : undefined,
    knowsAbout: d.services.map(item => item.name),
  };
  return <main className="professional-vitrine">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
    <a className="pv-skip" href="#solicitar">Pular para o agendamento</a>
    <ProfessionalDisplay {...d} whatsappUrl={whatsapp} />
    <PublicAppointmentForm slug={slug} services={d.services} locations={d.locations} whatsapp={whatsapp} />
    {(d.bio || d.education || d.specialty || d.city || d.services.length > 0) && <section className="pv-section" aria-labelledby="pv-about">
      <div className="pv-wrap"><p className="pv-kicker">CONHEÇA</p><h2 id="pv-about">Sobre</h2>
        {d.bio ? <p className="pv-preserve">{d.bio}</p> : <p>{[d.specialty, d.city, d.services.map(service => service.name).join(", ")].filter(Boolean).join(" · ")}</p>}
        {d.education && <div><h3>Formação e especialidades</h3><p className="pv-preserve">{d.education}</p></div>}
      </div>
    </section>}
    <ProfessionalGallery images={d.media.gallery} />
    {d.services.length > 0 && <section className="pv-section" aria-labelledby="pv-services"><div className="pv-wrap"><p className="pv-kicker">ATENDIMENTOS</p><h2 id="pv-services">Serviços</h2><ul className="pv-services">{d.services.map((item, i) => <li key={item.id}><span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span><h3>{item.name}</h3><p>Duração aproximada: {item.duration} min</p></li>)}</ul></div></section>}
    {(d.locations.length > 0 || d.homeCare || d.city) && <section className="pv-section pv-dark" aria-labelledby="pv-location"><div className="pv-wrap"><p className="pv-kicker">LOCAL E ATENDIMENTO</p><h2 id="pv-location">Onde atendo</h2>{d.city && <p>{d.city}</p>}{d.locations.map(item => <div className="pv-location" key={item.id}><strong>{item.name}</strong>{item.address && <p>{item.address}</p>}</div>)}{d.homeCare && <p>Atendimento domiciliar. Consulte a região atendida ao solicitar.</p>}</div></section>}
    <section className="pv-section" aria-labelledby="pv-faq"><div className="pv-wrap"><h2 id="pv-faq">Dúvidas sobre o agendamento</h2>
      <details><summary>Como confirmo o agendamento?</summary><p>Selecione um horário para solicitar ou envie sua preferência. O atendimento só fica confirmado após o contato da profissional.</p></details>
      {d.homeCare && <details><summary>Há atendimento domiciliar?</summary><p>Sim. Consulte a região atendida e combine os detalhes no contato.</p></details>}
    </div></section>
    <footer className="pv-footer"><a href="https://fisioappsaude.com">Agendamento pelo FisioApp Saúde</a></footer>
  </main>;
}
