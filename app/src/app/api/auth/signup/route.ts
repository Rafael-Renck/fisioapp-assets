import { randomBytes } from "node:crypto";
import { hashPassword, noStore, normalizeEmail, readPlatform, updatePlatform, validEmail, createSession, type ModuleLicense, type Space, type User } from "../../../../lib/platform";
import { defaultModulesForOperation } from "../../../../lib/modules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function cors(request: Request, response: Response) {
  const origin = request.headers.get("origin");
  const allowed = process.env.FISIOAPP_SITE_ORIGIN || "https://fisioappsaude.com";
  if (origin === allowed) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Credentials", "true");
  }
  response.headers.set("Vary", "Origin");
  return noStore(response);
}

export async function OPTIONS(request: Request) {
  const response = new Response(null, { status: 204 });
  response.headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  response.headers.set("Access-Control-Allow-Headers", "Content-Type");
  return cors(request, response);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body.name || "").trim().slice(0, 120);
    const email = normalizeEmail(body.email);
    const whatsapp = String(body.whatsapp || "").replace(/\D/g, "").slice(0, 15);
    const area = String(body.area || "").trim();
    const password = typeof body.password === "string" ? body.password : "";
    const source = String(body.source || "direto").slice(0, 80);
    const utm = Object.fromEntries(["utm_source", "utm_medium", "utm_campaign", "utm_content"].map(key => [key, String(body.utm?.[key] || "").slice(0, 120)]));
    if (name.length < 3 || !validEmail(email) || whatsapp.length < 10 || !["Fisioterapia", "Pilates", "Doula", "Mais de uma"].includes(area) || password.length < 8 || password.length > 256) throw new Error("Confira nome, e-mail, WhatsApp, área e senha. A senha deve ter pelo menos 8 caracteres.");
    const credentials = await hashPassword(password);
    const created = await updatePlatform(platform => {
      if (platform.users.some(user => user.email === email)) throw new Error("Este e-mail já está cadastrado. Tente entrar no sistema.");
      const now = new Date();
      const spaceId = randomBytes(16).toString("hex");
      const operationType = "consultorio" as const;
      const modules = defaultModulesForOperation(operationType);
      const space: Space = { id: spaceId, name: name, operationType, clinicType: area, specialties: [area], plan: "FisioApp Saúde — R$ 60/mês", status: "active", createdAt: now.toISOString(), accessMode: "demo", modules, demoStartedAt: now.toISOString(), demoEndsAt: new Date(now.getTime() + 7 * 86_400_000).toISOString(), subscriptionStatus: "none" };
      const pilatesLicense: ModuleLicense | null = modules.includes("pilates") ? { module: "pilates", status: "active", startsAt: now.toISOString(), endsAt: space.demoEndsAt, plan: "Teste", updatedAt: now.toISOString() } : null;
      if (pilatesLicense) space.moduleLicenses = [pilatesLicense];
      const user: User = { id: randomBytes(16).toString("hex"), email, name, ...credentials, role: "physio", spaceId, active: true, whatsappPhone: whatsapp, createdAt: now.toISOString(), mustChangePassword: false };
      platform.spaces.push(space); platform.users.push(user);
      return { space, user, createdAt: now.toISOString(), demoEndsAt: space.demoEndsAt!, source, area, whatsapp, utm };
    });
    const response = Response.json({ ok: true, redirect: process.env.FISIOAPP_PUBLIC_URL || "https://app.fisioappsaude.com", trialEndsAt: created.demoEndsAt }, { status: 201, headers: { "Set-Cookie": await createSession(created.user.id, request) } });
    const result = cors(request, response);
    notifySignup(created).catch(error => console.error("Falha ao notificar novo cadastro:", error));
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Não foi possível criar seu acesso.";
    return cors(request, Response.json({ error: message }, { status: message.includes("já está") ? 409 : 400 }));
  }
}

async function notifySignup(data: { user: User; area: string; whatsapp: string; createdAt: string; source: string; utm: Record<string, string> }) {
  const payload = { event: "novo_cadastro_teste", name: data.user.name, email: data.user.email, area: data.area, whatsapp: data.whatsapp, createdAt: data.createdAt, source: data.source, utm: data.utm };
  if (process.env.SIGNUP_NOTIFICATION_WEBHOOK_URL) await fetch(process.env.SIGNUP_NOTIFICATION_WEBHOOK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  if (process.env.RESEND_API_KEY && process.env.FOUNDER_NOTIFICATION_EMAIL) await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: process.env.RESEND_FROM_EMAIL || "FisioApp <onboarding@resend.dev>", to: [process.env.FOUNDER_NOTIFICATION_EMAIL], subject: `Novo teste FisioApp: ${data.user.name}`, html: `<p><strong>${data.user.name}</strong> iniciou o teste de 7 dias.</p><p>Área: ${data.area}<br>WhatsApp: ${data.whatsapp}<br>E-mail: ${data.user.email}</p>` }) });
}
