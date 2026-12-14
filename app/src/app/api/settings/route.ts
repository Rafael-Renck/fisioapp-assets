import { randomUUID } from "node:crypto";
import { forbidden, hasActiveModuleLicense, noStore, readPlatform, settingsSpace, updatePlatform } from "../../../lib/platform";
import { errorResponse, minutes, readDb, updateDb, type ClinicalFormField, type Location, type Service } from "../../../lib/store";
import { normalizeClinicModules, type ClinicModule } from "../../../lib/modules";
export const runtime = "nodejs";
export async function GET(request: Request) { const id = await settingsSpace(request); if (!id) return forbidden(); const { profile, locations, services, insurances, insuranceSessionValues, config, clinicalFormsConfig } = await readDb(id); const space = (await readPlatform()).spaces.find(item => item.id === id); const configuredModules = normalizeClinicModules(space?.modules, space?.operationType || "clinica"); const legacyPilates = configuredModules.includes("pilates") && !Array.isArray(space?.moduleLicenses) ? { module: "pilates", status: "active" as const, startsAt: space?.createdAt || new Date().toISOString(), plan: space?.plan, updatedAt: new Date().toISOString() } : null; return noStore(Response.json({ profile, locations, services, insurances, insuranceSessionValues, config, clinicalFormsConfig, clinicalRecordMode: space?.clinicalRecordMode || "pelvic", spaceModules: configuredModules.filter(module => hasActiveModuleLicense(space, module)), pilatesLicense: space?.moduleLicenses?.find(item => item.module === "pilates") || legacyPilates, operationType: space?.operationType || "clinica" })); }
export async function PUT(request: Request) {
  const id = await settingsSpace(request); if (!id) return forbidden();
  try {
    const body = await request.json();
    if (body.action === "modules") throw new Error("Os módulos são contratados e ativados pelo Superadmin. Esta tela gerencia apenas a operação do Studio.");
    if (body.action === "clinical_records") {
      const clinicalRecordMode = String(body.clinicalRecordMode || "");
      if (!["pelvic", "trauma_orthopedics", "both"].includes(clinicalRecordMode)) throw new Error("Selecione uma configuração de prontuário válida.");
      const result = await updatePlatform(platform => { const space = platform.spaces.find(item => item.id === id); if (!space) throw new Error("Consultório não encontrado."); space.clinicalRecordMode = clinicalRecordMode as typeof space.clinicalRecordMode; return { clinicalRecordMode: space.clinicalRecordMode }; });
      return noStore(Response.json(result));
    }
    if (body.action === "clinical_form_config") {
      const model = body.model === "strength" ? "strength" : body.model === "orthopedic" ? "orthopedic" : null;
      if (!model || !Array.isArray(body.fields) || body.fields.length > 30) throw new Error("Configuração do formulário inválida.");
      const fields: ClinicalFormField[] = body.fields.map((raw: unknown) => {
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Campo inválido.");
        const item = raw as Record<string, unknown>, id = String(item.id || ""), label = String(item.label || "").trim(), type = String(item.type || "");
        const options = Array.isArray(item.options) ? item.options.map(value => String(value).trim()).filter(Boolean) : [];
        if (!/^[a-f0-9-]{1,80}$/.test(id) || !label || label.length > 120 || !["text", "textarea", "number", "date", "select"].includes(type) || options.length > 30 || options.some(value => value.length > 120) || type === "select" && options.length < 2) throw new Error(`Revise o campo “${label || "sem nome"}”.`);
        return { id, label, type: type as ClinicalFormField["type"], required: item.required === true, options: type === "select" ? options : [] };
      });
      const result = await updateDb(id, db => { db.clinicalFormsConfig[model] = fields; return db.clinicalFormsConfig; });
      return noStore(Response.json(result));
    }
    const result = await updateDb(id, db => {
      if (body.action === "profile") {
        const displayName = String(body.displayName || "").trim(), registration = String(body.registration || "").trim(), phone = String(body.phone || "").trim(), email = String(body.email || "").trim(), cbo = String(body.cbo || "").trim(), pixKey = String(body.pixKey || "").trim();
        if (!displayName || displayName.length > 120 || registration.length > 80 || phone.length > 40 || email.length > 254 || pixKey.length > 160) throw new Error("Dados do perfil inválidos.");
        db.profile = { ...db.profile, displayName, registration, phone, email, pixKey }; return db.profile;
      }
      if (body.action === "document_branding") {
        const documentLogo = String(body.documentLogo || ""), signatureImage = String(body.signatureImage || ""), documentAccent = String(body.documentAccent || "#206f5f");
        if (documentLogo && (!/^data:image\/(png|jpeg|webp);base64,/.test(documentLogo) || documentLogo.length > 750_000)) throw new Error("A marca enviada é inválida ou muito grande.");
        if (signatureImage && (!/^data:image\/(png|jpeg|webp);base64,/.test(signatureImage) || signatureImage.length > 750_000)) throw new Error("O carimbo com assinatura é inválido ou muito grande.");
        if (!/^#[0-9a-f]{6}$/i.test(documentAccent)) throw new Error("Escolha uma cor válida.");
        db.profile = { ...db.profile, documentLogo, signatureImage, documentAccent }; return db.profile;
      }
      if (body.action === "location") {
        const name = String(body.name || "").trim(), address = String(body.address || "").trim();
        if (!name || name.length > 120 || address.length > 240 || typeof body.active !== "boolean") throw new Error("Dados do local inválidos.");
        const existing = db.locations.find(item => item.id === body.id);
        if (body.id && !existing) throw new Error("Local não encontrado.");
        if (existing) { Object.assign(existing, { name, address, active: body.active }); return existing; }
        const item: Location = { id: randomUUID(), name, address, active: body.active }; db.locations.push(item); return item;
      }
      if (body.action === "service") {
        const name = String(body.name || "").trim(), duration = Number(body.duration);
        if (!name || name.length > 120 || !Number.isInteger(duration) || duration < 15 || duration > 480 || typeof body.active !== "boolean") throw new Error("Dados do atendimento inválidos.");
        const existing = db.services.find(item => item.id === body.id);
        if (body.id && !existing) throw new Error("Atendimento não encontrado.");
        if (existing) { Object.assign(existing, { name, duration, active: body.active }); return existing; }
        const item: Service = { id: randomUUID(), name, duration, active: body.active }; db.services.push(item); return item;
      }
      if (body.action === "insurance") {
        const name = String(body.name || "").trim();
        if (!name || name.length > 120) throw new Error("Nome do convênio inválido.");
        if (body.remove) {
          db.insurances = db.insurances.filter(item => item !== name);
          delete db.insuranceSessionValues[name];
        } else {
          const sessionValue = Number(body.sessionValue);
          if (!Number.isFinite(sessionValue) || sessionValue < 0 || sessionValue > 1000000) throw new Error("Valor da sessão inválido.");
          const existingName = db.insurances.find(item => item.toLowerCase() === name.toLowerCase());
          const storedName = existingName || name;
          if (!existingName) db.insurances.push(name);
          db.insuranceSessionValues[storedName] = Math.round(sessionValue * 100);
        }
        return { insurances: db.insurances, insuranceSessionValues: db.insuranceSessionValues };
      }
      if (body.action === "schedule") {
        const days = body.days, duration = Number(body.duration), capacity = Number(body.capacity);
        if (!Array.isArray(days) || days.length !== 7 || !days.every(day => day && typeof day.active === "boolean" && minutes(day.start) >= 0 && minutes(day.end) > minutes(day.start)) || !Number.isInteger(duration) || duration < 15 || duration > 480 || !Number.isInteger(capacity) || capacity < 1 || capacity > 100) throw new Error("Expediente inválido.");
        db.config = { days: days.map(day => ({ active: day.active, start: day.start, end: day.end })), duration, capacity }; return db.config;
      }
      throw new Error("Ação desconhecida.");
    });
    return noStore(Response.json(result));
  } catch (error) { return errorResponse(error); }
}
