"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ChangePassword, LogoutButton } from "../../components/account-actions";
import { OwnerManagement } from "../../components/owner-management";
import { SettingsSection } from "../../components/settings-section";
import { Icon } from "../../components/icon";
import { WhatsAppAssistantSettings } from "../../components/whatsapp-assistant-settings";
import { ProfessionalPageSettings } from "../../components/professional-page-settings";
import { ClinicalFormBuilder } from "../../components/clinical-form-builder";
import { DocumentBrandingSettings } from "../../components/document-branding-settings";
import type { ClinicalFormField, ClinicalFormsConfig, Config, Location, Profile, Service } from "../../lib/store";

type Data = { profile: Profile; locations: Location[]; services: Service[]; insurances: string[]; insuranceSessionValues: Record<string, number>; config: Config; clinicalRecordMode: "pelvic" | "trauma_orthopedics" | "both"; clinicalFormsConfig: ClinicalFormsConfig };
const weekdays = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export default function SettingsPage() {
  const [data, setData] = useState<Data | null>(null);
  const [notice, setNotice] = useState("");
  const [mustChange, setMustChange] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [isManager, setIsManager] = useState(false);
  const [authLoaded, setAuthLoaded] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/settings", { cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível carregar as configurações.");
    setData(await response.json());
  }, []);
  useEffect(() => {
    fetch("/api/auth/me").then(response => response.json()).then(user => {
      setMustChange(!!user.mustChangePassword);
      setIsOwner(user.role === "owner");
      const manager = user.role === "owner" || user.role === "physio" || user.role === "admin";
      setIsManager(manager && !user.mustChangePassword);
      if (manager && !user.mustChangePassword) load().catch(error => setNotice(error.message));
      setAuthLoaded(true);
    }).catch(() => { setNotice("Não foi possível carregar a conta."); setAuthLoaded(true); });
  }, [load]);

  async function save(body: Record<string, unknown>, message = "Configuração salva.") {
    try {
      const response = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await load();
      setNotice(message);
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível salvar.");
      return false;
    }
  }
  function fields(event: FormEvent<HTMLFormElement>) { event.preventDefault(); return new FormData(event.currentTarget); }

  return <>
    <div className="page-heading"><div><p className="eyebrow">MEU ESPAÇO</p><h1>Configurações</h1><p className="muted">Abra uma seção para ajustar seu consultório.</p></div><LogoutButton /></div>
    {notice && <div className="success-message settings-toast" role="status"><span>{notice}</span><button type="button" className="icon-button" onClick={() => setNotice("")} aria-label="Fechar aviso">×</button></div>}
    {mustChange && <p className="agenda-alert settings-notice">Troque sua senha temporária para acessar o restante do sistema.</p>}
    {authLoaded && <div className="settings-accordion-list">
      {isManager && <Link href="/configuracoes/usuarios" className="settings-users-link"><span className="settings-users-link-icon"><Icon name="patients" size={23} /></span><span><strong>Gerenciar usuários</strong><small>Cadastre pessoas da equipe e controle seus acessos</small></span><span aria-hidden="true">→</span></Link>}
      {isOwner && <OwnerManagement />}

      {data && <>
      <SettingsSection icon="help" title="Luma no WhatsApp" description="Converse com a Luma usando um número autorizado">
        <WhatsAppAssistantSettings />
      </SettingsSection>

      <SettingsSection icon="sparkles" title="Página profissional" description="Divulgue seus serviços e receba solicitações de atendimento">
        <ProfessionalPageSettings />
      </SettingsSection>

      <SettingsSection icon="notes" title="Identidade dos documentos" description="Use sua marca e suas cores nos PDFs" meta={data.profile.documentLogo ? "Marca configurada" : "FisioApp"}>
        <DocumentBrandingSettings profile={data.profile} onSave={save} />
      </SettingsSection>

      <SettingsSection icon="notes" title="Modelos de prontuário" description="Defina quais formulários clínicos ficam disponíveis" meta={data.clinicalRecordMode === "pelvic" ? "Pélvica" : data.clinicalRecordMode === "trauma_orthopedics" ? "Traumato e Ortopedia" : "Pélvica e Traumato"}>
        <form className="settings-form" onSubmit={event => { const f = fields(event); save({ action: "clinical_records", clinicalRecordMode: f.get("clinicalRecordMode") }, "Modelos de prontuário atualizados."); }}>
          <label>Formulários clínicos<select name="clinicalRecordMode" defaultValue={data.clinicalRecordMode}><option value="pelvic">Somente Fisioterapia Pélvica</option><option value="trauma_orthopedics">Somente Traumato e Ortopedia</option><option value="both">Pélvica e Traumato e Ortopedia</option></select><small>Em “Ambas”, a área escolhida no cadastro do paciente define os formulários exibidos.</small></label>
          <button className="primary">Salvar modelos</button>
        </form>
        {data.clinicalRecordMode !== "pelvic" && <ClinicalFormBuilder config={data.clinicalFormsConfig} onSave={(model: "orthopedic" | "strength", customFields: ClinicalFormField[]) => save({ action: "clinical_form_config", model, fields: customFields }, "Personalização do formulário salva.")} />}
      </SettingsSection>

      <SettingsSection icon="patients" title="Perfil profissional" description="Nome, registro e contato exibidos no seu espaço" meta={data.profile.displayName || "Não preenchido"}>
        <form key={JSON.stringify(data.profile)} className="settings-form settings-form-grid" onSubmit={event => { const f = fields(event); save({ action: "profile", displayName: f.get("displayName"), registration: f.get("registration"), phone: f.get("phone"), email: f.get("email"), pixKey: f.get("pixKey") }); }}>
          <label>Nome de exibição<input name="displayName" required maxLength={120} defaultValue={data.profile.displayName} /></label>
          <label>Registro profissional<input name="registration" maxLength={80} defaultValue={data.profile.registration} /></label>
          <label>Telefone<input name="phone" type="tel" maxLength={40} defaultValue={data.profile.phone} /></label>
          <label>E-mail profissional<input name="email" type="email" defaultValue={data.profile.email} /></label>
          <label>Chave Pix para contratos de doulagem<input name="pixKey" maxLength={160} defaultValue={data.profile.pixKey || ""} placeholder="CPF, e-mail, telefone ou chave aleatória" /></label>
          <button className="primary">Salvar perfil</button>
        </form>
      </SettingsSection>

      <SettingsSection icon="home" title="Locais de atendimento" description="Endereços onde você atende" meta={`${data.locations.filter(item => item.active).length} ativo(s)`}>
        <p className="muted">Desativar um local preserva sua identificação nos atendimentos antigos.</p>
        {data.locations.length > 0 && <div className="settings-list">{data.locations.map(item => <form key={item.id} className="settings-item settings-item-form" onSubmit={event => { const f = fields(event); save({ action: "location", id: item.id, name: f.get("name"), address: f.get("address"), active: f.get("active") === "on" }); }}><input aria-label="Nome do local" name="name" required defaultValue={item.name} /><input aria-label="Endereço" name="address" defaultValue={item.address} /><label className="check-row"><input name="active" type="checkbox" defaultChecked={item.active} /> Ativo</label><button className="secondary">Salvar</button></form>)}</div>}
        <form className="settings-form settings-inline-form" onSubmit={event => { const form = event.currentTarget, f = fields(event); save({ action: "location", name: f.get("name"), address: f.get("address"), active: true }, "Local adicionado.").then(saved => { if (saved) form.reset(); }); }}>
          <label>Novo local<input name="name" required maxLength={120} placeholder="Clínica Centro" /></label>
          <label>Endereço<input name="address" maxLength={240} placeholder="Rua e número" /></label>
          <button className="primary">Adicionar local</button>
        </form>
      </SettingsSection>

      <SettingsSection icon="notes" title="Tipos de atendimento" description="Serviços e duração das sessões" meta={`${data.services.filter(item => item.active).length} ativo(s)`}>
        {data.services.length > 0 && <div className="settings-list">{data.services.map(item => <form key={item.id} className="settings-item settings-item-form" onSubmit={event => { const f = fields(event); save({ action: "service", id: item.id, name: f.get("name"), duration: f.get("duration"), active: f.get("active") === "on" }); }}><input aria-label="Tipo de atendimento" name="name" required defaultValue={item.name} /><label>Duração (min)<input name="duration" type="number" min="15" max="480" required defaultValue={item.duration} /></label><label className="check-row"><input name="active" type="checkbox" defaultChecked={item.active} /> Ativo</label><button className="secondary">Salvar</button></form>)}</div>}
        <form className="settings-form settings-inline-form" onSubmit={event => { const form = event.currentTarget, f = fields(event); save({ action: "service", name: f.get("name"), duration: f.get("duration"), active: true }, "Tipo adicionado.").then(saved => { if (saved) form.reset(); }); }}>
          <label>Novo tipo<input name="name" required maxLength={120} placeholder="Avaliação inicial" /></label>
          <label>Duração (min)<input name="duration" type="number" min="15" max="480" defaultValue="60" required /></label>
          <button className="primary">Adicionar tipo</button>
        </form>
      </SettingsSection>

      <SettingsSection icon="heart" title="Convênios" description="Opções disponíveis no cadastro de pacientes" meta={`${data.insurances.length} cadastrado(s)`}>
        <div className="settings-list">{data.insurances.map(name => <form className="settings-item settings-item-form" key={name} onSubmit={event => { const f = fields(event); save({ action: "insurance", name, sessionValue: f.get("sessionValue") }, "Valor da sessão salvo."); }}><strong>{name}</strong><label>Valor da sessão (R$)<input name="sessionValue" type="number" min="0" max="1000000" step="0.01" required defaultValue={((data.insuranceSessionValues?.[name] || 0) / 100).toFixed(2)} /></label><button className="secondary">Salvar</button><button type="button" className="secondary" onClick={() => save({ action: "insurance", name, remove: true }, "Convênio removido da lista.")}>Remover</button></form>)}</div>
        <form className="settings-form settings-inline-form" onSubmit={event => { const form = event.currentTarget, f = fields(event); save({ action: "insurance", name: f.get("name"), sessionValue: f.get("sessionValue") }, "Convênio adicionado.").then(saved => { if (saved) form.reset(); }); }}><label>Novo convênio<input name="name" required maxLength={120} /></label><label>Valor da sessão (R$)<input name="sessionValue" type="number" min="0" max="1000000" step="0.01" required placeholder="0,00" /></label><button className="primary">Adicionar convênio</button></form>
      </SettingsSection>

      <SettingsSection icon="clock" title="Horários e capacidade" description="Expediente, duração padrão e vagas" meta={`${data.config.days.filter(day => day.active).length} dia(s) ativo(s)`}>
        <p className="muted">Ajustes no expediente valem para novos agendamentos.</p>
        <form className="settings-form" onSubmit={event => { event.preventDefault(); save({ action: "schedule", ...data.config }); }}>
          <div className="settings-schedule">
            <div className="settings-schedule-heading"><span>Dia de atendimento</span><span>Início</span><span>Fim</span></div>
            {data.config.days.map((day, index) => <div className="settings-schedule-row" key={index}>
              <label className="settings-day-toggle"><input type="checkbox" checked={day.active} onChange={event => setData(current => current && ({ ...current, config: { ...current.config, days: current.config.days.map((item, i) => i === index ? { ...item, active: event.target.checked } : item) } }))} /><span>{weekdays[index]}</span></label>
              <label><span className="sr-only">Início de {weekdays[index]}</span><input type="time" value={day.start} disabled={!day.active} onChange={event => setData(current => current && ({ ...current, config: { ...current.config, days: current.config.days.map((item, i) => i === index ? { ...item, start: event.target.value } : item) } }))} /></label>
              <label><span className="sr-only">Fim de {weekdays[index]}</span><input type="time" value={day.end} disabled={!day.active} onChange={event => setData(current => current && ({ ...current, config: { ...current.config, days: current.config.days.map((item, i) => i === index ? { ...item, end: event.target.value } : item) } }))} /></label>
            </div>)}
          </div>
          <div className="settings-form-grid settings-schedule-extra"><label>Duração padrão (min)<input type="number" min="15" max="480" value={data.config.duration} onChange={event => setData({ ...data, config: { ...data.config, duration: Number(event.target.value) } })} /></label><label>Vagas por horário<input type="number" min="1" max="100" value={data.config.capacity} onChange={event => setData({ ...data, config: { ...data.config, capacity: Number(event.target.value) } })} /></label></div>
          <button className="primary">Salvar horários</button>
        </form>
      </SettingsSection>
      </>}

      <SettingsSection key={mustChange ? "must-change" : "security"} icon="check" title="Segurança da conta" description="Altere sua senha de acesso" defaultOpen={mustChange}>
        <ChangePassword />
      </SettingsSection>
    </div>}
  </>;
}
