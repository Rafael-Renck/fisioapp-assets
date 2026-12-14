"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SettingsSection } from "./settings-section";
import { CLINIC_MODULES, defaultModulesForOperation, modulesForOperation, normalizeClinicModules, type ClinicModule } from "../lib/modules";

const CLINIC_SPECIALTIES = ["Fisioterapia", "Psicologia", "Psiquiatria", "Nutrição", "Fonoaudiologia", "Terapia ocupacional", "Clínica médica", "Enfermagem", "Terapias integrativas"];

type PhysioSpace = {
  id: string;
  name: string;
  operationType?: "consultorio" | "clinica";
  clinicType?: string;
  specialties?: string[];
  email: string;
  plan: string;
  status: "active" | "suspended";
  accessMode?: "subscription" | "demo";
  access: { mode: "subscription" | "demo"; expired: boolean; daysRemaining: number | null; demoEndsAt: string | null };
  subscriptionStatus?: "none" | "contract_pending" | "payment_pending" | "active";
  modules?: ClinicModule[];
  clinicalRecordMode?: "pelvic" | "trauma_orthopedics" | "both";
  subscriptionRequest?: { legalName: string; taxId: string; email: string; phone: string; plan: string; acceptedAt: string; contractVersion: string };
};
type AdminData = { spaces: PhysioSpace[]; legacyAvailable: boolean };

export function OwnerManagement() {
  const [data, setData] = useState<AdminData | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDemo, setEditingDemo] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch("/api/admin", { cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível carregar os espaços.");
    setData(await response.json());
  }, []);
  useEffect(() => { load().catch(error => setNotice(error.message)); }, [load]);

  async function send(method: "POST" | "PATCH", body: Record<string, unknown>) {
    const response = await fetch("/api/admin", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Não foi possível salvar.");
    await load();
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    try {
      await send("POST", { name: fields.get("name"), email: fields.get("email"), password: fields.get("password"), operationType: fields.get("operationType"), clinicType: fields.get("clinicType"), specialties: fields.getAll("specialties"), modules: fields.getAll("modules"), clinicalRecordMode: fields.get("clinicalRecordMode"), accessMode: fields.get("demo") === "on" ? "demo" : "subscription", demoDays: fields.get("demoDays"), useLegacyData: fields.get("legacy") === "on" });
      form.reset();
      setDemoEnabled(false);
      setNotice(demoEnabled ? "Demonstração criada. O prazo começou agora." : "Acesso criado. Compartilhe a senha temporária diretamente com o fisioterapeuta.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível criar o acesso."); }
    finally { setBusy(false); }
  }

  async function changeStatus(space: PhysioSpace) {
    setBusy(true);
    try {
      const status = space.status === "active" ? "suspended" : "active";
      await send("PATCH", { action: "space", id: space.id, name: space.name, plan: space.plan, status });
      setNotice(status === "suspended" ? "Acesso suspenso." : "Acesso reativado.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível atualizar o acesso."); }
    finally { setBusy(false); }
  }

  async function activateSubscription(space: PhysioSpace) {
    setBusy(true);
    try {
      await send("PATCH", { action: "activate_subscription", id: space.id });
      setNotice(`Assinatura de ${space.name} ativada e acesso liberado.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível ativar a assinatura."); }
    finally { setBusy(false); }
  }

  async function saveSpace(event: FormEvent<HTMLFormElement>, space: PhysioSpace) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const newPassword = String(fields.get("newPassword") || "");
    const confirmPassword = String(fields.get("confirmPassword") || "");
    if (newPassword !== confirmPassword) {
      setNotice("A confirmação da nova senha não confere.");
      return;
    }
    setBusy(true);
    try {
      await send("PATCH", { action: "edit_space", id: space.id, name: fields.get("name"), email: fields.get("email"), plan: fields.get("plan"), operationType: fields.get("operationType"), clinicType: fields.get("clinicType"), specialties: String(fields.get("specialties") || "").split(","), modules: fields.getAll("modules"), clinicalRecordMode: fields.get("clinicalRecordMode"), accessMode: editingDemo ? "demo" : "subscription", demoDays: fields.get("demoDays"), newPassword, confirmPassword });
      setEditingId(null);
      setNotice(newPassword ? "Consultório atualizado. A nova senha temporária deverá ser trocada no próximo acesso." : editingDemo ? "Consultório atualizado. O novo período de demonstração começou agora." : "Consultório atualizado.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível editar o consultório."); }
    finally { setBusy(false); }
  }

  function startEditing(space: PhysioSpace) {
    setEditingId(space.id);
    setEditingDemo(space.access.mode === "demo");
    setNotice("");
  }

  function accessDescription(space: PhysioSpace) {
    if (space.status === "suspended") return "Acesso suspenso";
    if (space.access.mode !== "demo") return "Assinatura ativa";
    if (space.access.expired) return `Demo expirada${space.access.demoEndsAt ? ` em ${new Date(space.access.demoEndsAt).toLocaleDateString("pt-BR")}` : ""}`;
    return `Demo ativa · ${space.access.daysRemaining} dia(s) restante(s) · até ${new Date(space.access.demoEndsAt!).toLocaleDateString("pt-BR")}`;
  }

  function contractDescription(space: PhysioSpace) {
    if (space.subscriptionStatus === "payment_pending") return "Contrato aceito · aguardando ativação";
    if (space.subscriptionStatus === "contract_pending") return "Contrato pendente";
    if (space.subscriptionStatus === "active") return "Contrato ativo";
    return "";
  }

  return <SettingsSection icon="home" title="Consultórios cadastrados" description="Adicione, edite e parametrize seus consultórios" meta={`${data?.spaces.length || 0} cadastrado(s)`}>
    <p className="muted">Cada espaço possui seus próprios dados, equipe, módulos, tipo de operação e regras de atendimento.</p>
    {notice && <p role="status" className="success-message">{notice}</p>}
    <form className="settings-form" onSubmit={create}>
      <label>Nome do espaço<input name="name" required maxLength={120} placeholder="Consultório Ana Lima" /></label>
      <input type="hidden" name="operationType" value="consultorio" />
      <label>Área ou modelo de atendimento<input name="clinicType" defaultValue="Consultório de saúde" maxLength={80} placeholder="Ex.: consultório multiprofissional" /></label>
      <label>Especialidades<select name="specialties" multiple size={4} defaultValue={["Fisioterapia"]}>{CLINIC_SPECIALTIES.map(specialty => <option key={specialty} value={specialty}>{specialty}</option>)}</select><small>Use Ctrl/Cmd para selecionar mais de uma.</small></label>
      <label>E-mail de acesso<input name="email" type="email" required /></label>
      <label>Senha temporária<input name="password" type="password" minLength={12} required autoComplete="new-password" /><small>O profissional deverá trocá-la no primeiro acesso.</small></label>
      <label>Modelos de prontuário<select name="clinicalRecordMode" defaultValue="pelvic"><option value="pelvic">Fisioterapia Pélvica</option><option value="trauma_orthopedics">Traumato e Ortopedia</option><option value="both">Pélvica e Traumato e Ortopedia</option></select></label>
      <fieldset className="module-picker"><legend>Módulos do consultório</legend><p>Selecione os recursos que este consultório poderá utilizar.</p><div>{modulesForOperation("consultorio").map(module => <label key={module.id}><input name="modules" type="checkbox" value={module.id} defaultChecked={defaultModulesForOperation("consultorio").includes(module.id)} /><span><strong>{module.label}</strong><small>{module.description}</small></span></label>)}</div></fieldset>
      <label className="check-row"><input name="demo" type="checkbox" checked={demoEnabled} onChange={event => setDemoEnabled(event.target.checked)} /> Criar como versão demo</label>
      {demoEnabled && <label>Duração da demonstração<input name="demoDays" type="number" min="1" max="365" defaultValue="14" required /><small>O acesso será bloqueado automaticamente ao final desse prazo.</small></label>}
      {data?.legacyAvailable && <label className="check-row"><input name="legacy" type="checkbox" /> Usar neste espaço os dados antigos do sistema</label>}
      <button className="primary" disabled={busy}>Criar consultório</button>
    </form>
    <h3>Meus consultórios</h3>
    {data?.spaces.length ? <div className="settings-list">{data.spaces.map(space => editingId === space.id ? <form className="settings-item settings-space-edit" key={space.id} onSubmit={event => saveSpace(event, space)}><div className="settings-space-edit-grid"><label>Nome do espaço<input name="name" defaultValue={space.name} required maxLength={120} /></label><label>Tipo de clínica<input name="clinicType" defaultValue={space.clinicType || "Clínica de saúde"} maxLength={80} /></label><label>Especialidades<input name="specialties" defaultValue={(space.specialties || []).join(", ")} /><small>Separe por vírgula.</small></label><label>E-mail de acesso<input name="email" type="email" defaultValue={space.email} required /></label><label>Plano<input name="plan" defaultValue={space.plan} required maxLength={80} /></label><label>Modelos de prontuário<select name="clinicalRecordMode" defaultValue={space.clinicalRecordMode || "pelvic"}><option value="pelvic">Fisioterapia Pélvica</option><option value="trauma_orthopedics">Traumato e Ortopedia</option><option value="both">Pélvica e Traumato e Ortopedia</option></select></label><label>Modalidade<select value={editingDemo ? "demo" : "subscription"} onChange={event => setEditingDemo(event.target.value === "demo")}><option value="subscription">Assinatura</option><option value="demo">Versão demo</option></select></label>{editingDemo && <label>Duração da nova demo<input name="demoDays" type="number" min="1" max="365" defaultValue={space.access.daysRemaining || 14} required /><small>Ao salvar, o prazo começará novamente a partir de hoje.</small></label>}<label>Nova senha (opcional)<input name="newPassword" type="password" minLength={12} maxLength={256} autoComplete="new-password" placeholder="Mínimo de 12 caracteres" /><small>Preencha apenas se quiser redefinir a senha.</small></label><label>Confirmar nova senha<input name="confirmPassword" type="password" minLength={12} maxLength={256} autoComplete="new-password" placeholder="Repita a nova senha" /></label></div><fieldset className="module-picker module-picker-edit"><legend>Módulos disponíveis</legend><div>{CLINIC_MODULES.map(module => <label key={module.id}><input name="modules" type="checkbox" value={module.id} defaultChecked={normalizeClinicModules(space.modules).includes(module.id)} /><span><strong>{module.label}</strong><small>{module.description}</small></span></label>)}</div></fieldset><div className="settings-item-actions"><button type="button" className="secondary" disabled={busy} onClick={() => setEditingId(null)}>Cancelar</button><button className="primary" disabled={busy}>Salvar alterações</button></div></form> : <div className={`settings-item ${space.subscriptionStatus === "payment_pending" ? "subscription-requested" : ""}`} key={space.id}><div><strong>{space.name}</strong><p>{space.email}</p><div className="space-module-tags"><span>{space.clinicType || "Clínica de saúde"}</span>{(space.specialties || []).map(specialty => <span key={specialty}>{specialty}</span>)}<span>{space.clinicalRecordMode === "trauma_orthopedics" ? "Prontuário: Traumato" : space.clinicalRecordMode === "both" ? "Prontuário: Pélvica + Traumato" : "Prontuário: Pélvica"}</span>{normalizeClinicModules(space.modules).map(id => <span key={id}>{CLINIC_MODULES.find(module => module.id === id)?.label}</span>)}</div><span className={`space-access-status ${space.access.expired ? "expired" : space.access.mode}`}>{accessDescription(space)}</span>{contractDescription(space) && <span className="space-contract-status">{contractDescription(space)}</span>}{space.subscriptionRequest && <small className="space-contract-detail">{space.subscriptionRequest.legalName} · {space.subscriptionRequest.email} · aceite em {new Date(space.subscriptionRequest.acceptedAt).toLocaleDateString("pt-BR")}</small>}</div><div className="settings-item-actions">{space.subscriptionRequest && <Link className="secondary" href={`/assinatura/contrato/${space.id}`}>Ver contrato PDF</Link>}<button className="secondary" disabled={busy} onClick={() => startEditing(space)}>Editar</button>{space.access.mode === "demo" && <button className="primary" disabled={busy} onClick={() => activateSubscription(space)}>{space.subscriptionStatus === "payment_pending" ? "Confirmar e ativar" : "Ativar assinatura"}</button>}{!space.access.expired && <button className="secondary" disabled={busy} onClick={() => changeStatus(space)}>{space.status === "active" ? "Suspender" : "Reativar"}</button>}</div></div>)}</div> : <p className="muted">Nenhum fisioterapeuta cadastrado.</p>}
  </SettingsSection>;
}
