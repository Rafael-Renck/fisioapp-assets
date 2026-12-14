import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { readDb } from "./store";
import { ensureDailyBackup, readDocument, writeDocument } from "./persistence";
import { normalizeClinicModules, type ClinicModule, type OperationType } from "./modules";

const scrypt = promisify(scryptCallback);
const dataDir = process.env.FISIOAPP_DATA_DIR || path.join(process.cwd(), ".data");
const file = path.join(dataDir, "platform.json");
const setupFile = path.join(dataDir, "setup-token");
const cookieName = "fisioapp_session";
const sessionAge = 7 * 24 * 60 * 60;

export type Role = "owner" | "physio" | "admin" | "professional" | "therapist" | "reception" | "financial" | "staff" | "patient";
export type TeamRole = "admin" | "professional" | "therapist" | "reception" | "financial";
export const isManager = (role: Role) => role === "owner" || role === "physio" || role === "admin";
export const canAccessClinical = (role: Role) => isManager(role) || role === "professional" || role === "therapist" || role === "staff";
export type User = { id: string; email: string; name?: string; salt: string; passwordHash: string; role: Role; spaceId?: string; patientId?: string; active?: boolean; cbo?: string; professionalCouncil?: string; professionalNumber?: string; professionalUf?: string; createdAt?: string; mustChangePassword?: boolean; googleSub?: string; whatsappPhone?: string };
export type Space = {
  id: string;
  name: string;
  operationType?: OperationType;
  clinicType?: string;
  specialties?: string[];
  plan: string;
  status: "active" | "suspended";
  createdAt: string;
  accessMode?: "subscription" | "demo";
  modules?: ClinicModule[];
  moduleLicenses?: ModuleLicense[];
  clinicalRecordMode?: "pelvic" | "trauma_orthopedics" | "both";
  demoStartedAt?: string;
  demoEndsAt?: string;
  subscriptionStatus?: "none" | "contract_pending" | "payment_pending" | "active";
  subscriptionRequest?: {
    legalName: string; taxId: string; address: string; email: string; phone: string;
    plan: string; requestedAt: string; acceptedAt: string; acceptedIp: string;
    contractVersion: string; contractNumber: string; activatedAt?: string;
  };
};
export type ModuleLicense = { module: ClinicModule; status: "active" | "suspended" | "expired"; startsAt: string; endsAt?: string; plan?: string; seats?: number; updatedAt: string };
export function hasActiveModuleLicense(space: Space | undefined, module: ClinicModule, now = Date.now()) {
  if (!space) return false;
  const licenses = space.moduleLicenses;
  if (Array.isArray(licenses)) {
    const license = licenses.find(item => item.module === module);
    if (!license || license.status !== "active") return false;
    const starts = Date.parse(license.startsAt);
    const ends = license.endsAt ? Date.parse(license.endsAt) : Number.POSITIVE_INFINITY;
    return (!Number.isFinite(starts) || starts <= now) && (!Number.isFinite(ends) || ends > now);
  }
  // Compatibilidade com espaços antigos, antes da contratação por módulo.
  return normalizeClinicModules(space.modules, space.operationType || "clinica").includes(module);
}
export type SpaceAccess = { mode: "subscription" | "demo"; expired: boolean; daysRemaining: number | null; demoEndsAt: string | null };
export function spaceAccess(space: Space, now = Date.now()): SpaceAccess {
  if (space.accessMode !== "demo" || !space.demoEndsAt) return { mode: "subscription", expired: false, daysRemaining: null, demoEndsAt: null };
  const endsAt = Date.parse(space.demoEndsAt);
  const expired = !Number.isFinite(endsAt) || endsAt <= now;
  return { mode: "demo", expired, daysRemaining: expired ? 0 : Math.ceil((endsAt - now) / 86_400_000), demoEndsAt: space.demoEndsAt };
}
export function canUseSpace(space: Space | undefined) { return !!space && space.status === "active" && !spaceAccess(space).expired; }
export type PlatformSettings = { brandName: string; supportEmail: string; defaultPlan: string };
export type PatientInvite = { tokenHash: string; spaceId: string; patientId: string; expiresAt: number };
export type PatientRegistrationInvite = { tokenHash: string; spaceId: string; expiresAt: number; usedAt?: number };
export type PlatformSession = { tokenHash: string; userId: string; expiresAt: number; supportSpaceId?: string; supportStartedAt?: string; lastSeenAt?: number; currentPath?: string; currentFeature?: string; userAgent?: string };
export type UsageCounter = { spaceId: string; date: string; feature: string; count: number; lastUsedAt: string };
export type SupportTicket = { id: string; spaceId: string; openedBy: string; category: "duvida" | "erro" | "financeiro" | "sugestao"; subject: string; description: string; priority: "baixa" | "normal" | "alta" | "urgente"; status: "novo" | "em_atendimento" | "aguardando_cliente" | "resolvido"; attachment?: string; attachmentName?: string; context: { path: string; userAgent: string; createdAt: string }; messages: { id: string; authorId: string; authorName: string; role: "cliente" | "suporte"; text: string; createdAt: string }[]; createdAt: string; updatedAt: string };
export async function getPatientLink(token: unknown) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return null;
  const platform = await readPlatform();
  const link = (platform.patientInvites || []).find(item => item.tokenHash === createHash("sha256").update(token).digest("hex") && item.expiresAt > Date.now());
  if (!link || !canUseSpace(platform.spaces.find(item => item.id === link.spaceId))) return null;
  const patient = (await readDb(link.spaceId)).patients.find(item => item.id === link.patientId && item.status !== "Arquivado" && item.status !== "Alta" && item.portalAccessActive);
  return patient ? { spaceId: link.spaceId, patientId: link.patientId, patientName: patient.name } : null;
}
export type WhatsAppConversation = { phone: string; userId: string; draft: Record<string, string | boolean>; pending?: { actionType: "create_patient" | "book_appointment"; reply: string }; updatedAt: number };
export type CoexyChannel = { id: string; spaceId: string; name: string; status: "pending" | "active" | "disconnected" | "suspended"; connectUrl: string; phoneNumberId?: string | null; wabaId?: string | null; displayPhoneNumber?: string | null; channelToken: string; connectedAt?: string | null; updatedAt: string };
export type Platform = { users: User[]; spaces: Space[]; sessions: PlatformSession[]; patientInvites: PatientInvite[]; patientRegistrationInvites?: PatientRegistrationInvite[]; whatsappConversations?: WhatsAppConversation[]; coexyChannels?: CoexyChannel[]; coexyWebhookId?: string; coexyHmacSecret?: string; usageCounters?: UsageCounter[]; supportTickets?: SupportTicket[]; settings: PlatformSettings };
const defaults = (): Platform => ({ users: [], spaces: [], sessions: [], patientInvites: [], patientRegistrationInvites: [], whatsappConversations: [], coexyChannels: [], usageCounters: [], supportTickets: [], settings: { brandName: "FisioApp", supportEmail: "", defaultPlan: "Individual" } });
let queue: Promise<unknown> = Promise.resolve();

export async function readPlatform(): Promise<Platform> {
  const saved = (await readDocument<Platform>("platform", file, defaults)).value;
  return { ...defaults(), ...saved, settings: { ...defaults().settings, ...saved.settings } };
}
export function updatePlatform<T>(change: (platform: Platform) => T | Promise<T>): Promise<T> {
  const task = queue.then(async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const current = await readDocument<Platform>("platform", file, defaults);
      const saved = current.value;
      const platform = { ...defaults(), ...saved, settings: { ...defaults().settings, ...saved.settings } };
      const result = await change(platform);
      if (await writeDocument("platform", current.version, platform)) {
        await ensureDailyBackup().catch(error => console.error("Falha no backup diário:", error));
        return result;
      }
    }
    throw new Error("Os dados foram alterados simultaneamente. Tente novamente.");
  });
  queue = task.catch(() => undefined);
  return task;
}
export function normalizeEmail(value: unknown) { return String(value || "").trim().toLowerCase(); }
export function validEmail(value: string) { return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
export function validPassword(value: unknown): value is string { return typeof value === "string" && value.length >= 12 && value.length <= 256; }
export async function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const passwordHash = (await scrypt(password, salt, 64) as Buffer).toString("hex");
  return { salt, passwordHash };
}
export async function checkPassword(password: string, user: User) {
  const incoming = Buffer.from((await hashPassword(password, user.salt)).passwordHash, "hex");
  const saved = Buffer.from(user.passwordHash, "hex");
  return incoming.length === saved.length && timingSafeEqual(incoming, saved);
}
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export function cookieHeader(token: string, request: Request, maxAge = sessionAge) {
  const secure = request.headers.get("x-forwarded-proto") === "https" || new URL(request.url).protocol === "https:";
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}
export function readCookie(request: Request) {
  const value = request.headers.get("cookie")?.split(";").map(v => v.trim()).find(v => v.startsWith(`${cookieName}=`));
  return value?.slice(cookieName.length + 1) || "";
}
export async function createSession(userId: string, request: Request) {
  const token = randomBytes(32).toString("hex");
  await updatePlatform(platform => {
    platform.sessions = platform.sessions.filter(s => s.expiresAt > Date.now());
    platform.sessions.push({ tokenHash: tokenHash(token), userId, expiresAt: Date.now() + sessionAge * 1000 });
  });
  return cookieHeader(token, request);
}
export async function revokeSession(request: Request) {
  const token = readCookie(request);
  if (token) await updatePlatform(platform => { platform.sessions = platform.sessions.filter(s => s.tokenHash !== tokenHash(token)); });
}
export async function getSession(request: Request): Promise<{ user: User; space?: Space; supportMode?: boolean } | null> {
  const token = readCookie(request);
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const platform = await readPlatform();
  const session = platform.sessions.find(s => s.tokenHash === tokenHash(token) && s.expiresAt > Date.now());
  if (!session) return null;
  let user = platform.users.find(u => u.id === session.userId);
  if (!user || user.active === false) return null;
  const supportMode = user.role === "owner" && !!session.supportSpaceId;
  if (supportMode && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const path = new URL(request.url).pathname;
    if (!path.startsWith("/api/admin") && path !== "/api/settings" && path !== "/api/support" && path !== "/api/presence" && path !== "/api/auth/logout") return null;
  }
  const currentSpaceId = supportMode ? session.supportSpaceId : user.spaceId;
  let space = currentSpaceId ? platform.spaces.find(s => s.id === currentSpaceId) : undefined;
  if (user.role === "owner" && !space) {
    const ownerId = user.id;
    const migrated = await updatePlatform(current => {
      const owner = current.users.find(item => item.id === ownerId);
      if (!owner) throw new Error("Conta não encontrada.");
      let ownSpace = current.spaces.find(item => item.id === owner.spaceId);
      if (!ownSpace) {
        ownSpace = { id: randomBytes(16).toString("hex"), name: "Meu consultório", plan: "Administrador", status: "active", createdAt: new Date().toISOString() };
        current.spaces.push(ownSpace);
        owner.spaceId = ownSpace.id;
      }
      return { owner, ownSpace };
    });
    user = migrated.owner;
    space = migrated.ownSpace;
  }
  if (user.role !== "owner" && !canUseSpace(space)) return null;
  if (user.role === "patient") {
    if (!user.patientId || !space) return null;
    const patient = (await readDb(space.id)).patients.find(item => item.id === user.patientId);
    if (!patient || (patient.status === "Arquivado" || patient.status === "Alta") || !patient.portalAccessActive) return null;
  }
  return { user, space, supportMode };
}
export function publicUser(user: User, space?: Space, supportMode = false) { const modules = space ? normalizeClinicModules(space.modules, space.operationType || "clinica").filter(module => hasActiveModuleLicense(space, module)) : []; return { id: user.id, email: user.email, name: user.name || "", role: user.role, spaceId: supportMode ? space?.id : user.spaceId, patientId: user.patientId, spaceName: space?.name, operationType: space?.operationType || "clinica", spaceModules: modules, clinicalRecordMode: space?.clinicalRecordMode || "pelvic", spaceAccess: space ? spaceAccess(space) : null, subscriptionStatus: space?.subscriptionStatus || (space?.accessMode === "subscription" ? "active" : "none"), supportMode, mustChangePassword: !!user.mustChangePassword }; }

export async function updatePresence(request: Request, path: string, feature: string) {
  const raw = readCookie(request); if (!raw) return;
  const hash = tokenHash(raw), now = Date.now(), today = new Date(now).toISOString().slice(0, 10);
  await updatePlatform(platform => {
    const session = platform.sessions.find(item => item.tokenHash === hash && item.expiresAt > now); if (!session) return;
    const user = platform.users.find(item => item.id === session.userId); if (!user) return;
    const spaceId = user.role === "owner" && session.supportSpaceId ? session.supportSpaceId : user.spaceId;
    const changed = session.currentFeature !== feature;
    Object.assign(session, { lastSeenAt: now, currentPath: path.slice(0, 180), currentFeature: feature.slice(0, 80), userAgent: (request.headers.get("user-agent") || "").slice(0, 240) });
    if (!spaceId || !changed || feature === "Superadmin") return;
    platform.usageCounters ||= [];
    platform.usageCounters = platform.usageCounters.filter(item => item.date >= new Date(now - 90 * 86_400_000).toISOString().slice(0, 10));
    const counter = platform.usageCounters.find(item => item.spaceId === spaceId && item.date === today && item.feature === feature);
    if (counter) { counter.count++; counter.lastUsedAt = new Date(now).toISOString(); }
    else platform.usageCounters.push({ spaceId, date: today, feature, count: 1, lastUsedAt: new Date(now).toISOString() });
  });
}
export async function recordUsage(request: Request, feature: string) {
  const raw = readCookie(request); if (!raw) return;
  const hash = tokenHash(raw), now = Date.now(), today = new Date(now).toISOString().slice(0, 10);
  await updatePlatform(platform => {
    const session = platform.sessions.find(item => item.tokenHash === hash && item.expiresAt > now); if (!session) return;
    const user = platform.users.find(item => item.id === session.userId); if (!user) return;
    const spaceId = user.role === "owner" && session.supportSpaceId ? session.supportSpaceId : user.spaceId; if (!spaceId) return;
    platform.usageCounters ||= [];
    const counter = platform.usageCounters.find(item => item.spaceId === spaceId && item.date === today && item.feature === feature);
    if (counter) { counter.count++; counter.lastUsedAt = new Date(now).toISOString(); }
    else platform.usageCounters.push({ spaceId, date: today, feature, count: 1, lastUsedAt: new Date(now).toISOString() });
  });
}
export async function setSupportSpace(request: Request, spaceId: string | null) {
  const raw = readCookie(request); if (!raw) throw new Error("Sessão não encontrada.");
  const hash = tokenHash(raw);
  return updatePlatform(platform => {
    const session = platform.sessions.find(item => item.tokenHash === hash && item.expiresAt > Date.now());
    const user = session && platform.users.find(item => item.id === session.userId);
    if (!session || user?.role !== "owner") throw new Error("Acesso exclusivo do Superadmin.");
    if (spaceId && (!platform.spaces.some(item => item.id === spaceId) || spaceId === user.spaceId)) throw new Error("Consultório inválido.");
    if (spaceId) { session.supportSpaceId = spaceId; session.supportStartedAt = new Date().toISOString(); }
    else { delete session.supportSpaceId; delete session.supportStartedAt; }
    return spaceId;
  });
}
export async function physioSpace(request: Request) {
  const session = await getSession(request);
  return session && session.user.role !== "patient" && !session.user.mustChangePassword ? session.space?.id || null : null;
}
export async function licensedModuleSpace(request: Request, module: ClinicModule) {
  const session = await getSession(request);
  return session && session.user.role !== "patient" && !session.user.mustChangePassword && hasActiveModuleLicense(session.space, module) ? session.space?.id || null : null;
}
export async function clinicalSpace(request: Request) {
  const session = await getSession(request);
  return session && canAccessClinical(session.user.role) && !session.user.mustChangePassword ? session.space?.id || null : null;
}
export async function settingsSpace(request: Request) {
  const session = await getSession(request);
  return session && isManager(session.user.role) && !session.user.mustChangePassword ? session.space?.id || null : null;
}
export async function patientContext(request: Request) {
  const session = await getSession(request);
  return session?.user.role === "patient" && session.space && session.user.patientId ? { spaceId: session.space.id, patientId: session.user.patientId } : null;
}
export function forbidden() { return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 })); }
export async function ensureSetupToken() {
  if ((await readPlatform()).users.some(user => user.role === "owner")) return false;
  await mkdir(dataDir, { recursive: true, mode: 0o700 });
  try { await writeFile(setupFile, randomBytes(24).toString("hex"), { flag: "wx", mode: 0o600 }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
  return true;
}
export async function createOwner(token: string, email: string, password: string) {
  email = normalizeEmail(email);
  if (!validEmail(email) || !validPassword(password)) throw new Error("Informe um e-mail válido e uma senha de pelo menos 12 caracteres.");
  await ensureSetupToken();
  const saved = (await readFile(setupFile, "utf8")).trim();
  const candidate = Buffer.from(token);
  const expected = Buffer.from(saved);
  if (candidate.length !== expected.length || !timingSafeEqual(candidate, expected)) throw new Error("Código de instalação inválido.");
  const credentials = await hashPassword(password);
  const user = await updatePlatform(platform => {
    if (platform.users.some(item => item.role === "owner")) throw new Error("A conta do dono já foi criada.");
    const space: Space = { id: randomBytes(16).toString("hex"), name: "Meu consultório", plan: "Administrador", status: "active", createdAt: new Date().toISOString() };
    const item: User = { id: randomBytes(16).toString("hex"), email, ...credentials, role: "owner", spaceId: space.id };
    platform.spaces.push(space);
    platform.users.push(item);
    return item;
  });
  await unlink(setupFile).catch(() => undefined);
  return user;
}
export function noStore(response: Response) { response.headers.set("Cache-Control", "no-store"); return response; }
