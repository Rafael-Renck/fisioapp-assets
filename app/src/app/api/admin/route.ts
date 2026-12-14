import { randomBytes } from "node:crypto";
import { access } from "node:fs/promises";
import path from "node:path";
import { getSession, hashPassword, noStore, normalizeEmail, readPlatform, spaceAccess, updatePlatform, validEmail, validPassword, type ModuleLicense, type Space, type User } from "../../../lib/platform";
import { normalizeClinicModules } from "../../../lib/modules";
export const runtime = "nodejs";
async function owner(request: Request) { return (await getSession(request))?.user.role === "owner"; }
const denied = () => noStore(Response.json({ error: "Acesso exclusivo do dono do sistema." }, { status: 403 }));
export async function GET(request: Request) {
  if (!await owner(request)) return denied();
  const platform = await readPlatform();
  const legacyFile = path.join(process.env.FISIOAPP_DATA_DIR || path.join(process.cwd(), ".data"), "fisioapp.json");
  const legacyAvailable = !platform.spaces.some(space => space.id === "legacy") && await access(legacyFile).then(() => true, () => false);
  return noStore(Response.json({ settings: platform.settings, spaces: platform.spaces.filter(space => space.operationType !== "clinica" && platform.users.some(user => user.role === "physio" && user.spaceId === space.id)).map(space => ({ ...space, operationType: "consultorio" as const, access: spaceAccess(space), email: platform.users.find(user => user.role === "physio" && user.spaceId === space.id)?.email || "" })), legacyAvailable }));
}
export async function POST(request: Request) {
  if (!await owner(request)) return denied();
  try {
    const body = await request.json();
    const name = String(body.name || "").trim(), email = normalizeEmail(body.email), password = body.password;
    const accessMode = body.accessMode === "demo" ? "demo" : "subscription";
    const operationType = "consultorio" as const;
    const clinicalRecordMode = ["pelvic", "trauma_orthopedics", "both"].includes(body.clinicalRecordMode) ? body.clinicalRecordMode as Space["clinicalRecordMode"] : "pelvic";
    const modules = normalizeClinicModules(body.modules, operationType);
    const clinicType = String(body.clinicType || "Clínica de saúde").trim().slice(0, 80);
    const specialties = Array.isArray(body.specialties) ? body.specialties.map((value: unknown) => String(value).trim()).filter(Boolean).slice(0, 20) : [];
    const demoDays = Number(body.demoDays);
    if (!name || name.length > 120 || !validEmail(email) || !validPassword(password)) throw new Error("Informe nome, e-mail válido e senha temporária de pelo menos 12 caracteres.");
    if (!modules.length) throw new Error("Selecione pelo menos um módulo para o consultório.");
    if (accessMode === "demo" && (!Number.isInteger(demoDays) || demoDays < 1 || demoDays > 365)) throw new Error("A demonstração deve durar entre 1 e 365 dias.");
    if (body.useLegacyData) {
      const legacyFile = path.join(process.env.FISIOAPP_DATA_DIR || path.join(process.cwd(), ".data"), "fisioapp.json");
      if (!await access(legacyFile).then(() => true, () => false)) throw new Error("Não há dados antigos para atribuir.");
    }
    const credentials = await hashPassword(password);
    const space = await updatePlatform(platform => {
      if (platform.users.some(user => user.email === email)) throw new Error("Este e-mail já está cadastrado.");
      if (body.useLegacyData && platform.spaces.some(item => item.id === "legacy")) throw new Error("Os dados antigos já foram atribuídos.");
      const createdAt = new Date();
      const item: Space = { id: body.useLegacyData ? "legacy" : randomBytes(16).toString("hex"), name, operationType, clinicType, specialties, plan: platform.settings.defaultPlan, status: "active", createdAt: createdAt.toISOString(), accessMode, modules, clinicalRecordMode };
      if (modules.includes("pilates")) { const license: ModuleLicense = { module: "pilates", status: "active", startsAt: createdAt.toISOString(), plan: platform.settings.defaultPlan, updatedAt: createdAt.toISOString() }; item.moduleLicenses = [license]; }
      if (accessMode === "demo") {
        item.demoStartedAt = createdAt.toISOString();
        item.demoEndsAt = new Date(createdAt.getTime() + demoDays * 86_400_000).toISOString();
      }
      const user: User = { id: randomBytes(16).toString("hex"), email, ...credentials, role: "physio", spaceId: item.id, mustChangePassword: true };
      platform.spaces.push(item); platform.users.push(user); return item;
    });
    return noStore(Response.json(space, { status: 201 }));
  } catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Erro ao criar espaço." }, { status: 400 })); }
}
export async function PATCH(request: Request) {
  if (!await owner(request)) return denied();
  try {
    const body = await request.json();
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    if (body.action === "edit_space" && newPassword !== String(body.confirmPassword || "")) throw new Error("A confirmação da nova senha não confere.");
    if (body.action === "edit_space" && newPassword && !validPassword(newPassword)) throw new Error("A nova senha deve ter entre 12 e 256 caracteres.");
    const newCredentials = body.action === "edit_space" && newPassword ? await hashPassword(newPassword) : null;
    const result = await updatePlatform(platform => {
      if (body.action === "settings") {
        const brandName = String(body.brandName || "").trim(), supportEmail = String(body.supportEmail || "").trim(), defaultPlan = String(body.defaultPlan || "").trim();
        if (!brandName || brandName.length > 80 || supportEmail && !validEmail(supportEmail) || !defaultPlan || defaultPlan.length > 80) throw new Error("Configurações gerais inválidas.");
        platform.settings = { brandName, supportEmail, defaultPlan }; return platform.settings;
      }
      if (body.action === "space") {
        const space = platform.spaces.find(item => item.id === body.id && platform.users.some(user => user.role === "physio" && user.spaceId === item.id)); if (!space) throw new Error("Espaço não encontrado.");
        const name = String(body.name || "").trim(), plan = String(body.plan || "").trim();
        if (!name || name.length > 120 || !plan || plan.length > 80 || !["active", "suspended"].includes(body.status)) throw new Error("Dados do espaço inválidos.");
        Object.assign(space, { name, plan, status: body.status });
        if (body.status === "suspended") platform.sessions = platform.sessions.filter(session => !platform.users.some(user => user.spaceId === space.id && user.id === session.userId));
        return space;
      }
      if (body.action === "edit_space") {
        const space = platform.spaces.find(item => item.id === body.id && platform.users.some(user => user.role === "physio" && user.spaceId === item.id));
        const user = platform.users.find(item => item.role === "physio" && item.spaceId === body.id);
        if (!space || !user) throw new Error("Espaço não encontrado.");
        const name = String(body.name || "").trim();
        const email = normalizeEmail(body.email);
        const plan = String(body.plan || "").trim();
        const accessMode = body.accessMode === "demo" ? "demo" : "subscription";
        const operationType = body.operationType === "consultorio" ? "consultorio" : body.operationType === "clinica" ? "clinica" : space.operationType || "clinica";
        const clinicalRecordMode = ["pelvic", "trauma_orthopedics", "both"].includes(body.clinicalRecordMode) ? body.clinicalRecordMode as Space["clinicalRecordMode"] : "pelvic";
        const modules = normalizeClinicModules(body.modules, operationType);
        const clinicType = String(body.clinicType || "Clínica de saúde").trim().slice(0, 80);
        const specialties = Array.isArray(body.specialties) ? body.specialties.map((value: unknown) => String(value).trim()).filter(Boolean).slice(0, 20) : [];
        const demoDays = Number(body.demoDays);
        if (!name || name.length > 120 || !validEmail(email) || !plan || plan.length > 80) throw new Error("Dados do consultório inválidos.");
        if (!modules.length) throw new Error("Selecione pelo menos um módulo para o consultório.");
        if (platform.users.some(item => item.id !== user.id && item.email === email)) throw new Error("Este e-mail já está cadastrado.");
        if (accessMode === "demo" && (!Number.isInteger(demoDays) || demoDays < 1 || demoDays > 365)) throw new Error("A demonstração deve durar entre 1 e 365 dias.");
        space.name = name;
        space.operationType = operationType;
        space.clinicType = clinicType;
        space.specialties = specialties;
        space.plan = plan;
        space.accessMode = accessMode;
        space.modules = modules;
        const now = new Date().toISOString();
        if (modules.includes("pilates")) {
          const existing = space.moduleLicenses?.find(item => item.module === "pilates");
          const license: ModuleLicense = existing ? { ...existing, status: "active", updatedAt: now } : { module: "pilates", status: "active", startsAt: now, plan, updatedAt: now };
          space.moduleLicenses = [...(space.moduleLicenses || []).filter(item => item.module !== "pilates"), license];
        } else if (space.moduleLicenses) space.moduleLicenses = space.moduleLicenses.filter(item => item.module !== "pilates");
        space.clinicalRecordMode = clinicalRecordMode;
        user.email = email;
        if (newCredentials) Object.assign(user, newCredentials, { mustChangePassword: true });
        if (accessMode === "demo") {
          const startedAt = new Date();
          space.demoStartedAt = startedAt.toISOString();
          space.demoEndsAt = new Date(startedAt.getTime() + demoDays * 86_400_000).toISOString();
          space.status = "active";
        } else {
          delete space.demoStartedAt;
          delete space.demoEndsAt;
        }
        platform.sessions = platform.sessions.filter(session => session.userId !== user.id);
        return space;
      }
      if (body.action === "activate_subscription") {
        const space = platform.spaces.find(item => item.id === body.id && platform.users.some(user => user.role === "physio" && user.spaceId === item.id));
        if (!space) throw new Error("Espaço não encontrado.");
        space.accessMode = "subscription";
        delete space.demoStartedAt;
        delete space.demoEndsAt;
        space.status = "active";
        space.subscriptionStatus = "active";
        if (space.subscriptionRequest) space.subscriptionRequest.activatedAt = new Date().toISOString();
        return space;
      }
      throw new Error("Ação desconhecida.");
    });
    return noStore(Response.json(result));
  } catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Erro ao atualizar." }, { status: 400 })); }
}
