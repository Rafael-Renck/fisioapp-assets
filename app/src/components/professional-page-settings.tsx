"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Location, Profile, PublicProfessionalProfile, Service } from "../lib/store";
import { ProfessionalMediaEditor } from "./professional-media-editor";

type Data = { profile: PublicProfessionalProfile; professional: Pick<Profile, "displayName" | "registration">; services: Service[]; locations: Location[]; requests: number; canOfferHomeCare: boolean };
export function ProfessionalPageSettings() {
  const [data, setData] = useState<Data | null>(null), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const response = await fetch("/api/public-profile", { cache: "no-store" }), result = await response.json();
    if (!response.ok) throw new Error(result.error);
    setData(result);
  }, []);
  useEffect(() => { load().catch(error => setNotice(error.message)); }, [load]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/public-profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: form.get("enabled") === "on", allowIndexing: form.get("allowIndexing") === "on", slug: form.get("slug"), headline: form.get("headline"), bio: form.get("bio"), education: form.get("education"), specialty: form.get("specialty"), city: form.get("city"), offersHomeCare: form.get("offersHomeCare") === "on", whatsapp: form.get("whatsapp"), instagram: form.get("instagram"), serviceIds: form.getAll("serviceIds"), locationIds: form.getAll("locationIds"), palette: data?.profile.palette }) }), result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await load(); setNotice("Dados da página profissional salvos.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  }
  if (!data) return <p className="muted">{notice || "Carregando página profissional…"}</p>;
  const publicUrl = data.profile.slug ? `/profissional/${data.profile.slug}` : "";
  return <>
    <form className="settings-form professional-page-settings" onSubmit={submit} key={data.profile.slug}>
      <div className="professional-page-state"><div className="professional-publish-options"><label className="check-row"><input name="enabled" type="checkbox" defaultChecked={data.profile.enabled} /> Publicar minha página profissional</label><label className="check-row"><input name="allowIndexing" type="checkbox" defaultChecked={data.profile.allowIndexing} /> Permitir que minha página apareça no Google</label><small>A indexação pode levar alguns dias e depende dos mecanismos de busca.</small></div><div className="professional-page-links">{data.profile.enabled && publicUrl && <a href={publicUrl} target="_blank" rel="noreferrer">Abrir página pública</a>}</div></div>
      <div className="settings-form-grid"><label>Endereço público<div className="slug-input"><span>/profissional/</span><input name="slug" required maxLength={60} defaultValue={data.profile.slug} placeholder="ana-fisiopelvica" /></div></label><label>Chamada principal<input name="headline" maxLength={140} defaultValue={data.profile.headline} placeholder="Cuidado especializado em cada fase da mulher" /></label><label className="settings-wide-field">Apresentação<textarea name="bio" rows={5} maxLength={1200} defaultValue={data.profile.bio} placeholder="Conte sobre sua atuação, experiência e forma de cuidar." /></label><label className="settings-wide-field">Formação e especialidades<textarea name="education" rows={3} maxLength={600} defaultValue={data.profile.education} placeholder="Formação, pós-graduações e áreas de atuação." /></label><label>Especialidade pública<input name="specialty" maxLength={100} defaultValue={data.profile.specialty} /></label><label>Cidade pública<input name="city" maxLength={100} defaultValue={data.profile.city} /></label><label>WhatsApp público<input name="whatsapp" inputMode="numeric" maxLength={30} defaultValue={data.profile.whatsapp} placeholder="5581999999999" /></label><label>Instagram<input name="instagram" maxLength={100} defaultValue={data.profile.instagram} placeholder="seuusuario" /></label></div>
      <fieldset><legend>Serviços exibidos</legend><div className="public-options">{data.services.length ? data.services.map(item => <label className="check-row" key={item.id}><input name="serviceIds" value={item.id} type="checkbox" defaultChecked={data.profile.serviceIds.includes(item.id)} /> {item.name}</label>) : <p className="muted">Cadastre tipos de atendimento para exibi-los aqui.</p>}</div></fieldset>
      {data.canOfferHomeCare && <label className="check-row"><input type="checkbox" name="offersHomeCare" defaultChecked={data.profile.offersHomeCare} /> Informar na página que faço atendimento domiciliar</label>}
      <fieldset><legend>Locais exibidos</legend><p className="muted">Selecione somente locais com endereço comercial que pode ser divulgado. Não inclua endereço residencial nem de pacientes.</p><div className="public-options">{data.locations.length ? data.locations.map(item => <label className="check-row" key={item.id}><input name="locationIds" value={item.id} type="checkbox" defaultChecked={data.profile.locationIds.includes(item.id)} /> {item.name}</label>) : <p className="muted">Cadastre locais de atendimento para exibi-los aqui.</p>}</div></fieldset>
      {notice && <p role="status" className="success-message">{notice}</p>}<button className="primary" disabled={busy}>{busy ? "Salvando…" : "Salvar página profissional"}</button>
    </form>
    <ProfessionalMediaEditor key={data.profile.slug} profile={data.profile} name={data.professional.displayName} registration={data.professional.registration} services={data.services.filter(s => data.profile.serviceIds.includes(s.id))} />
  </>;
}
