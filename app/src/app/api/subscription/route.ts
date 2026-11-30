import { getSession, isManager, noStore, updatePlatform } from "../../../lib/platform";
import { requireObject } from "../../../lib/store";
import { SUBSCRIPTION_CONTRACT_VERSION, subscriptionContractNumber } from "../../../lib/subscription-contract";

export const runtime = "nodejs";
const clean = (value: unknown, limit: number) => String(value || "").trim().slice(0, limit);
const digits = (value: unknown) => String(value || "").replace(/\D/g, "");

export async function GET(request: Request) {
  const session = await getSession(request);
  if (session?.user.role === "owner") return noStore(Response.json({ owner: true }));
  if (!session?.space || !isManager(session.user.role)) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  return noStore(Response.json({
    spaceName: session.space.name, plan: session.space.plan,
    status: session.space.subscriptionStatus || (session.space.accessMode === "subscription" ? "active" : "none"),
    request: session.space.subscriptionRequest || null,
    spaceId: session.space.id, contractVersion: SUBSCRIPTION_CONTRACT_VERSION,
  }));
}

export async function POST(request: Request) {
  const session = await getSession(request);
  if (!session?.space || session.user.role === "owner" || !isManager(session.user.role)) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  try {
    const body = requireObject(await request.json());
    const legalName = clean(body.legalName, 160), taxId = digits(body.taxId), address = clean(body.address, 240);
    const email = clean(body.email, 254).toLowerCase(), phone = digits(body.phone), signature = clean(body.signature, 160);
    if (!legalName || ![11, 14].includes(taxId.length) || !address || !/^\S+@\S+\.\S+$/.test(email) || phone.length < 10) throw new Error("Preencha corretamente os dados do contratante.");
    if (signature.toLocaleLowerCase("pt-BR") !== legalName.toLocaleLowerCase("pt-BR")) throw new Error("A assinatura deve ser igual ao nome do contratante.");
    if (body.accepted !== true) throw new Error("Confirme a leitura e o aceite do contrato.");
    const now = new Date().toISOString();
    const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
    const acceptedIp = (forwarded || request.headers.get("x-real-ip") || "não informado").slice(0, 80);
    const result = await updatePlatform(platform => {
      const space = platform.spaces.find(item => item.id === session.space!.id);
      if (!space) throw new Error("Consultório não encontrado.");
      if (space.accessMode !== "demo") throw new Error("Este consultório já possui uma assinatura.");
      space.subscriptionStatus = "payment_pending";
      space.subscriptionRequest = { legalName, taxId, address, email, phone, plan: space.plan, requestedAt: now, acceptedAt: now, acceptedIp, contractVersion: SUBSCRIPTION_CONTRACT_VERSION, contractNumber: subscriptionContractNumber(space.id, now) };
      return space.subscriptionRequest;
    });
    return noStore(Response.json({ status: "payment_pending", request: result }, { status: 201 }));
  } catch (error) {
    return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível registrar o aceite." }, { status: 400 }));
  }
}
