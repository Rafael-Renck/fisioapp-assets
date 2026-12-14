"use client";

import { useEffect, useState } from "react";
import type { Patient } from "../lib/store";

const sourceOptions = ["Indicação médica", "Indicação de paciente", "Instagram", "Google", "WhatsApp", "Convênio", "Evento ou palestra"];

export function patientFromForm(data: FormData): Omit<Patient, "id" | "createdAt" | "updatedAt"> {
  const value = (name: string) => String(data.get(name) || "").trim();
  return {
    name: value("name"), phone: value("phone"), email: value("email"),
    birthDate: value("birthDate"), insurance: value("insurance"), notes: value("patientNotes"),
    pregnant: data.get("pregnant") === "on", dueDate: value("dueDate"), babyName: value("babyName"),
    careType: value("careType") || "Default", source: value("source"),
    clinicalArea: value("clinicalArea") === "trauma_orthopedics" ? "trauma_orthopedics" : "pelvic",
    referringDoctor: value("referringDoctor"),
    homeAddress: value("homeAddress"), homeAddressReference: value("homeAddressReference"), homeAccessNotes: value("homeAccessNotes"),
    caregiverName: value("caregiverName"), caregiverPhone: value("caregiverPhone"),
  };
}

export function PatientFields({ prefix, patient }: { prefix: string; patient?: Patient }) {
  const [pregnant, setPregnant] = useState(patient?.pregnant || false);
  const [insuranceOptions, setInsuranceOptions] = useState<string[]>([]);
  const [newInsurance, setNewInsurance] = useState("");
  const [addingInsurance, setAddingInsurance] = useState(false);
  const [insuranceError, setInsuranceError] = useState("");
  const [serviceOptions, setServiceOptions] = useState<string[]>([]);
  const [doctorOptions, setDoctorOptions] = useState<string[]>([]);
  const [insurance, setInsurance] = useState(patient?.insurance || "");
  const [careType, setCareType] = useState(patient?.careType && patient.careType !== "Default" ? patient.careType : "");
  const [clinicalArea, setClinicalArea] = useState<"pelvic" | "trauma_orthopedics">(patient?.clinicalArea || "pelvic");
  const [recordMode, setRecordMode] = useState<"pelvic" | "trauma_orthopedics" | "both">("pelvic");
  const [homeCareEnabled, setHomeCareEnabled] = useState(false);
  const initialSource = patient?.source || "";
  const [sourceChoice, setSourceChoice] = useState(sourceOptions.includes(initialSource) ? initialSource : initialSource ? "Outro" : "");
  const [customSource, setCustomSource] = useState(sourceOptions.includes(initialSource) ? "" : initialSource);
  useEffect(() => {
    fetch("/api/convenios", { cache: "no-store" }).then(response => response.ok ? response.json() : null).then(data => {
      if (Array.isArray(data?.insurances)) setInsuranceOptions(data.insurances);
    }).catch(() => undefined);
    fetch("/api/settings", { cache: "no-store" }).then(response => response.ok ? response.json() : null).then(data => {
      if (Array.isArray(data?.services)) setServiceOptions(data.services.filter((item: { active: boolean }) => item.active).map((item: { name: string }) => item.name));
    }).catch(() => undefined);
    fetch("/api/patients", { cache: "no-store" }).then(response => response.ok ? response.json() : null).then(data => {
      if (!Array.isArray(data)) return;
      const names = data.map((item: Patient) => item.referringDoctor?.trim()).filter((name: string | undefined): name is string => !!name);
      setDoctorOptions([...new Map(names.map((name: string) => [name.toLocaleLowerCase("pt-BR"), name])).values()].sort((a, b) => a.localeCompare(b, "pt-BR")));
    }).catch(() => undefined);
    fetch("/api/auth/me", { cache: "no-store" }).then(response => response.ok ? response.json() : null).then(user => {
      const mode = ["pelvic", "trauma_orthopedics", "both"].includes(user?.clinicalRecordMode) ? user.clinicalRecordMode as "pelvic" | "trauma_orthopedics" | "both" : "pelvic";
      setRecordMode(mode);
      if (mode !== "both") setClinicalArea(mode);
      setHomeCareEnabled(Array.isArray(user?.spaceModules) && user.spaceModules.includes("home_care"));
    }).catch(() => undefined);
  }, []);
  async function addInsurance() {
    const name = newInsurance.trim();
    if (!name) return;
    setAddingInsurance(true); setInsuranceError("");
    try {
      const response = await fetch("/api/convenios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível cadastrar o convênio.");
      setInsuranceOptions(result.insurances); setInsurance(name); setNewInsurance("");
    } catch (error) { setInsuranceError(error instanceof Error ? error.message : "Não foi possível cadastrar o convênio."); }
    finally { setAddingInsurance(false); }
  }
  return <div className="patient-fields">
    <div className="patient-fields-grid">
      <label htmlFor={`${prefix}-name`}>Nome completo <span aria-hidden="true">*</span><input id={`${prefix}-name`} name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder="Nome do paciente" defaultValue={patient?.name || ""} /></label>
      <label htmlFor={`${prefix}-birth`}>Data de nascimento<input id={`${prefix}-birth`} name="birthDate" type="date" defaultValue={patient?.birthDate || ""} /></label>
      <label htmlFor={`${prefix}-phone`}>Telefone<input id={`${prefix}-phone`} name="phone" type="tel" maxLength={30} autoComplete="tel" placeholder="(00) 00000-0000" defaultValue={patient?.phone || ""} /></label>
      <label htmlFor={`${prefix}-email`}>E-mail (opcional)<input id={`${prefix}-email`} name="email" type="email" maxLength={254} autoComplete="email" placeholder="paciente@email.com" defaultValue={patient?.email || ""} /></label>
      <div className="patient-insurance-field"><label htmlFor={`${prefix}-insurance`}>Convênio<select id={`${prefix}-insurance`} name="insurance" value={insurance} onChange={event => setInsurance(event.target.value)}><option value="">Selecione um convênio</option>{insurance && !insuranceOptions.includes(insurance) && <option value={insurance}>{insurance} (cadastro anterior)</option>}{insuranceOptions.map(name => <option key={name} value={name}>{name}</option>)}</select></label><div className="patient-add-insurance"><input aria-label="Novo convênio" value={newInsurance} onChange={event => setNewInsurance(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); addInsurance(); } }} placeholder="Novo convênio" maxLength={120} /><button type="button" className="secondary" onClick={addInsurance} disabled={addingInsurance || !newInsurance.trim()}>{addingInsurance ? "Adicionando..." : "Adicionar"}</button></div>{insuranceError && <small className="patient-insurance-error">{insuranceError}</small>}</div>
      <label htmlFor={`${prefix}-clinical-area`}>Área clínica<select id={`${prefix}-clinical-area`} name="clinicalArea" value={clinicalArea} onChange={event => setClinicalArea(event.target.value as "pelvic" | "trauma_orthopedics")} disabled={recordMode !== "both"}>{recordMode !== "trauma_orthopedics" && <option value="pelvic">Fisioterapia pélvica</option>}{recordMode !== "pelvic" && <option value="trauma_orthopedics">Traumato e Ortopedia</option>}</select>{recordMode !== "both" && <input type="hidden" name="clinicalArea" value={clinicalArea} />}<small>{recordMode === "both" ? "Escolha os formulários deste paciente." : "Definida nas configurações do consultório."}</small></label>
      <label htmlFor={`${prefix}-care`}>Tipo de atendimento<select id={`${prefix}-care`} name="careType" value={careType} onChange={event => setCareType(event.target.value)}><option value="">Selecione um tipo</option>{careType && !serviceOptions.includes(careType) && <option value={careType}>{careType} (cadastro anterior)</option>}{serviceOptions.map(name => <option key={name} value={name}>{name}</option>)}</select></label>
      <div className="patient-source-field"><label htmlFor={`${prefix}-source-choice`}>Origem do paciente<select id={`${prefix}-source-choice`} value={sourceChoice} onChange={event => setSourceChoice(event.target.value)}><option value="">Selecione uma origem</option>{sourceOptions.map(option => <option key={option} value={option}>{option}</option>)}<option value="Outro">Outro</option></select></label><input type="hidden" name="source" value={sourceChoice === "Outro" ? customSource : sourceChoice} />{sourceChoice === "Outro" && <label htmlFor={`${prefix}-source-custom`}>Outra origem<input id={`${prefix}-source-custom`} value={customSource} onChange={event => setCustomSource(event.target.value)} maxLength={120} placeholder="Informe a origem" required /></label>}</div>
      <label htmlFor={`${prefix}-doctor`}>Médico indicador<input id={`${prefix}-doctor`} name="referringDoctor" list={`${prefix}-doctor-options`} maxLength={120} defaultValue={patient?.referringDoctor || ""} placeholder="Digite ou selecione um médico" /><datalist id={`${prefix}-doctor-options`}>{doctorOptions.map(name => <option key={name} value={name} />)}</datalist></label>
    </div>
    {clinicalArea === "pelvic" && <div className="patient-pregnancy"><label htmlFor={`${prefix}-pregnant`}><input id={`${prefix}-pregnant`} name="pregnant" type="checkbox" checked={pregnant} onChange={event => setPregnant(event.target.checked)} /> Gestante</label>{pregnant && <><label htmlFor={`${prefix}-baby-name`}>Nome do bebê<input id={`${prefix}-baby-name`} name="babyName" maxLength={120} placeholder="Nome do bebê" defaultValue={patient?.babyName || ""} /></label><label htmlFor={`${prefix}-due`}>Data provável do parto<input id={`${prefix}-due`} name="dueDate" type="date" defaultValue={patient?.dueDate || ""} /></label></>}</div>}
    {homeCareEnabled && <fieldset className="patient-home-fields"><legend>Atendimento domiciliar</legend><p>Todos os campos são opcionais e ficam visíveis somente para profissionais autorizados.</p><div className="patient-fields-grid"><label htmlFor={`${prefix}-home-address`}>Endereço completo<input id={`${prefix}-home-address`} name="homeAddress" maxLength={300} autoComplete="street-address" placeholder="Rua, número, bairro, cidade e CEP" defaultValue={patient?.homeAddress || ""} /></label><label htmlFor={`${prefix}-home-reference`}>Ponto de referência<input id={`${prefix}-home-reference`} name="homeAddressReference" maxLength={200} placeholder="Ex.: portaria ao lado da farmácia" defaultValue={patient?.homeAddressReference || ""} /></label><label htmlFor={`${prefix}-caregiver-name`}>Cuidador ou responsável<input id={`${prefix}-caregiver-name`} name="caregiverName" maxLength={120} defaultValue={patient?.caregiverName || ""} /></label><label htmlFor={`${prefix}-caregiver-phone`}>Telefone do responsável<input id={`${prefix}-caregiver-phone`} name="caregiverPhone" type="tel" maxLength={30} autoComplete="tel" defaultValue={patient?.caregiverPhone || ""} /></label></div><label htmlFor={`${prefix}-home-access`}>Informações de acesso<textarea id={`${prefix}-home-access`} name="homeAccessNotes" maxLength={1000} rows={2} placeholder="Portaria, apartamento, escadas ou outra orientação importante" defaultValue={patient?.homeAccessNotes || ""} /></label></fieldset>}
    <label htmlFor={`${prefix}-notes`}>Observações do paciente<textarea id={`${prefix}-notes`} name="patientNotes" maxLength={2000} rows={3} defaultValue={patient?.notes || ""} /></label>
  </div>;
}
