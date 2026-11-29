import { createHash, randomBytes } from "node:crypto";
import { canUseSpace, noStore, physioSpace, readPlatform, updatePlatform } from "../../../lib/platform";
import { errorResponse, readDb, requireObject, updateDb, validDate, type Patient } from "../../../lib/store";

export const runtime = "nodejs";
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const validToken = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
function attachment(value: unknown) {
  const data = String(value || ""); if (!data) return "";
  if (!/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.test(data) || data.length > 2_900_000) throw new Error("A guia deve ser uma foto ou PDF de até 2 MB.");
  return data;
}

export async function POST(request: Request) {
  const spaceId = await physioSpace(request); if (!spaceId) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  const token = randomBytes(32).toString("hex");
  await updatePlatform(platform => {
    platform.patientRegistrationInvites = (platform.patientRegistrationInvites || []).filter(item => !item.usedAt && item.expiresAt > Date.now());
    platform.patientRegistrationInvites.push({ tokenHash: hash(token), spaceId, expiresAt: Date.now() + 7 * 86_400_000 });
  });
  const publicBaseUrl = (process.env.FISIOAPP_PUBLIC_URL || "https://app.fisioappsaude.com").replace(/\/$/, "");
  return noStore(Response.json({ url: `${publicBaseUrl}/cadastro-paciente/${token}`, path: `/cadastro-paciente/${token}`, expiresInDays: 7 }, { status: 201 }));
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token"); if (!validToken(token)) return noStore(Response.json({ error: "Link inválido." }, { status: 404 }));
  const platform = await readPlatform(), invite = (platform.patientRegistrationInvites || []).find(item => item.tokenHash === hash(token) && !item.usedAt && item.expiresAt > Date.now());
  if (!invite || !canUseSpace(platform.spaces.find(item => item.id === invite.spaceId))) return noStore(Response.json({ error: "Este link expirou ou já foi utilizado." }, { status: 404 }));
  const db = await readDb(invite.spaceId);
  return noStore(Response.json({ insurances: db.insurances }));
}

export async function PUT(request: Request) {
  let claimedHash = "";
  try {
    const body = requireObject(await request.json()), token = String(body.token || ""); if (!validToken(token)) throw new Error("Link inválido.");
    const name = String(body.name || "").trim(), email = String(body.email || "").trim(), phone = String(body.phone || "").trim();
    const birthDate = String(body.birthDate || ""), insurance = String(body.insurance || "").trim(), notes = String(body.notes || "").trim();
    const pregnant = body.pregnant === true, dueDate = String(body.dueDate || ""), babyName = String(body.babyName || "").trim();
    const authorizationGuide = attachment(body.authorizationGuide), authorizationGuideName = String(body.authorizationGuideName || "").trim().slice(0, 180);
    if (body.consent !== true) throw new Error("É necessário autorizar o envio dos dados.");
    if (name.length < 2 || name.length > 120) throw new Error("Informe seu nome completo.");
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new Error("Revise o e-mail informado.");
    if (phone.length > 30 || notes.length > 2000 || babyName.length > 120 || (birthDate && !validDate(birthDate)) || (dueDate && !validDate(dueDate)) || (!pregnant && (dueDate || babyName))) throw new Error("Revise os dados informados.");
    claimedHash = hash(token);
    const spaceId = await updatePlatform(platform => {
      const invite = (platform.patientRegistrationInvites || []).find(item => item.tokenHash === claimedHash && !item.usedAt && item.expiresAt > Date.now());
      if (!invite || !canUseSpace(platform.spaces.find(item => item.id === invite.spaceId))) throw new Error("Este link expirou ou já foi utilizado.");
      invite.usedAt = Date.now(); return invite.spaceId;
    });
    const patient = await updateDb(spaceId, db => {
      const selectedInsurance = db.insurances.includes(insurance) ? insurance : "";
      const number = db.patients.reduce((highest, item) => { const match = /^FPAC(\d+)$/.exec(item.id); return match ? Math.max(highest, Number(match[1])) : highest; }, 0) + 1;
      const now = new Date().toISOString();
      const item: Patient = { id: `FPAC${String(number).padStart(3, "0")}`, name, email, phone, birthDate, insurance: selectedInsurance, notes, pregnant, dueDate, babyName, careType: "Default", source: "Cadastro por link", referringDoctor: "", authorizationGuide, authorizationGuideName, selfRegisteredAt: now, consentAt: now, status: "", portalAccessActive: false, createdAt: now, updatedAt: now };
      db.patients.push(item); return item;
    });
    return noStore(Response.json({ id: patient.id, name: patient.name }, { status: 201 }));
  } catch (error) {
    if (claimedHash) await updatePlatform(platform => { const invite = (platform.patientRegistrationInvites || []).find(item => item.tokenHash === claimedHash); if (invite) delete invite.usedAt; }).catch(() => undefined);
    return errorResponse(error);
  }
}
