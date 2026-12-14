"use client";

import { useState, type ChangeEvent } from "react";
import type { ClinicalFormField, ClinicalFormsConfig } from "../lib/store";

const typeLabels: Record<ClinicalFormField["type"], string> = { text: "Texto curto", textarea: "Texto longo", number: "Número", date: "Data", select: "Lista de opções" };
const emptyField = (): ClinicalFormField => ({ id: crypto.randomUUID(), label: "", type: "text", required: false, options: [] });
const specialties = ["Fisioterapia", "Psicologia", "Psiquiatria", "Nutrição", "Fonoaudiologia", "Terapia ocupacional", "Clínica médica", "Enfermagem", "Terapias integrativas"];

export function ClinicalFormBuilder({ config, onSave }: { config: ClinicalFormsConfig; onSave: (model: "orthopedic" | "strength", fields: ClinicalFormField[]) => Promise<boolean> }) {
  const [model, setModel] = useState<"orthopedic" | "strength">("orthopedic");
  const [drafts, setDrafts] = useState<ClinicalFormsConfig>({ orthopedic: config.orthopedic.map(item => ({ ...item })), strength: config.strength.map(item => ({ ...item })) });
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false), [importNotice, setImportNotice] = useState("");
  const [specialty, setSpecialty] = useState("Fisioterapia");
  const fields = drafts[model];
  const update = (index: number, change: Partial<ClinicalFormField>) => setDrafts(current => ({ ...current, [model]: current[model].map((item, i) => i === index ? { ...item, ...change } : item) }));
  const move = (index: number, direction: -1 | 1) => setDrafts(current => { const values = [...current[model]], target = index + direction; if (target < 0 || target >= values.length) return current; [values[index], values[target]] = [values[target], values[index]]; return { ...current, [model]: values }; });
  async function save() { setBusy(true); try { await onSave(model, fields); } finally { setBusy(false); } }
  async function importModel(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; event.target.value = ""; if (!file) return;
    if (!["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 7_000_000) { setImportNotice("Envie um PDF, JPG, PNG ou WebP de até 7 MB."); return; }
    setImporting(true); setImportNotice("A Luma está lendo e organizando o modelo…");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("Não foi possível ler o arquivo.")); reader.readAsDataURL(file); });
      const response = await fetch("/api/ai/form-import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ file: dataUrl.split(",")[1], mimeType: file.type, fileName: file.name, specialty }) }), result = await response.json();
      if (!response.ok) throw new Error(result.error || "Não foi possível importar o modelo.");
      const imported = result.fields as ClinicalFormField[];
      setDrafts(current => ({ ...current, [model]: [...current[model], ...imported].slice(0, 30) }));
      setImportNotice(`${imported.length} campo(s) identificado(s). Revise abaixo e salve quando estiver correto.${result.warnings?.length ? ` Atenção: ${result.warnings.join(" ")}` : ""}`);
    } catch (error) { setImportNotice(error instanceof Error ? error.message : "Não foi possível importar o modelo."); } finally { setImporting(false); }
  }
  return <div className="clinical-form-builder">
    <div className="clinical-builder-models" role="tablist" aria-label="Modelo a personalizar"><button type="button" className={model === "orthopedic" ? "selected" : ""} onClick={() => setModel("orthopedic")}>Avaliação funcional</button><button type="button" className={model === "strength" ? "selected" : ""} onClick={() => setModel("strength")}>Avaliação de força</button></div>
    <div className="clinical-builder-intro"><div><strong>Campos adicionais</strong><p>Os campos técnicos do modelo permanecem disponíveis. Adicione informações específicas ou peça para a Luma transformar um modelo em campos editáveis.</p></div><div className="clinical-builder-intro-actions"><label>Especialidade<select value={specialty} onChange={event => setSpecialty(event.target.value)}>{specialties.map(item => <option key={item}>{item}</option>)}</select></label><label className="secondary">{importing ? "Analisando…" : "Importar modelo com a Luma"}<input hidden disabled={importing} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={importModel} /></label><button type="button" className="secondary" onClick={() => setDrafts(current => ({ ...current, [model]: [...current[model], emptyField()] }))}>+ Adicionar campo</button></div></div>
    {importNotice && <div className="clinical-import-notice" role="status">{importNotice}</div>}
    {fields.length ? <div className="clinical-builder-fields">{fields.map((field, index) => <article key={field.id} className="clinical-builder-field"><div className="clinical-builder-order"><button type="button" aria-label="Mover campo para cima" disabled={index === 0} onClick={() => move(index, -1)}>↑</button><button type="button" aria-label="Mover campo para baixo" disabled={index === fields.length - 1} onClick={() => move(index, 1)}>↓</button></div><div className="clinical-builder-grid"><label>Nome do campo<input value={field.label} maxLength={120} placeholder="Ex.: Histórico de cirurgias" onChange={event => update(index, { label: event.target.value })} /></label><label>Tipo<select value={field.type} onChange={event => update(index, { type: event.target.value as ClinicalFormField["type"], options: event.target.value === "select" ? field.options : [] })}>{Object.entries(typeLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>{field.type === "select" && <label className="clinical-builder-options">Opções <small>Uma por linha</small><textarea rows={3} value={field.options.join("\n")} onChange={event => update(index, { options: event.target.value.split("\n").map(value => value.trim()).filter(Boolean) })} placeholder={"Sim\nNão"} /></label>}<label className="check-row"><input type="checkbox" checked={field.required} onChange={event => update(index, { required: event.target.checked })} /> Preenchimento obrigatório</label></div><button type="button" className="secondary clinical-builder-remove" onClick={() => setDrafts(current => ({ ...current, [model]: current[model].filter((_, i) => i !== index) }))}>Remover</button></article>)}</div> : <div className="clinical-builder-empty"><strong>Nenhum campo adicional</strong><p>O formulário utiliza somente os campos técnicos do modelo original.</p></div>}
    <div className="clinical-builder-actions"><span>{fields.length} campo(s) personalizado(s)</span><button type="button" className="primary" disabled={busy || fields.some(field => !field.label.trim() || field.type === "select" && field.options.length < 2)} onClick={() => void save()}>{busy ? "Salvando..." : "Salvar personalização"}</button></div>
  </div>;
}
