import { clinicalSpace, forbidden, noStore } from "../../../../lib/platform";
import { errorResponse, readDb, requireObject, updateDb, type DoulaFinancialDefaults } from "../../../../lib/store";

export const runtime = "nodejs";
const paymentMethods = ["Pix", "Cartão de crédito", "Cartão de débito", "Transferência bancária", "Boleto", "Dinheiro"];
const empty = (): DoulaFinancialDefaults => ({ amountCents: 0, paymentAllocations: [{ method: "", amountCents: 0 }], depositAmountCents: 0, depositMethod: "", services: [] });

function parse(value: unknown): DoulaFinancialDefaults {
  const body = requireObject(value);
  const amountCents = Number(body.amountCents);
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 100_000_000) throw new Error("Informe um valor total válido.");
  if (!Array.isArray(body.paymentAllocations) || body.paymentAllocations.length < 1 || body.paymentAllocations.length > 2) throw new Error("Informe uma ou duas formas de pagamento.");
  const paymentAllocations = body.paymentAllocations.map(value => {
    const item = requireObject(value);
    const method = String(item.method || "");
    const valueCents = Number(item.amountCents);
    if (!paymentMethods.includes(method) || !Number.isSafeInteger(valueCents) || valueCents <= 0) throw new Error("Revise as formas de pagamento.");
    return { method, amountCents: valueCents };
  });
  if (new Set(paymentAllocations.map(item => item.method)).size !== paymentAllocations.length || paymentAllocations.reduce((sum, item) => sum + item.amountCents, 0) !== amountCents) throw new Error("As formas de pagamento devem somar o valor total.");
  const depositAmountCents = Number(body.depositAmountCents || 0);
  const depositMethod = String(body.depositMethod || "");
  if (!Number.isSafeInteger(depositAmountCents) || depositAmountCents < 0 || depositAmountCents > amountCents || depositAmountCents > 0 && !paymentAllocations.some(item => item.method === depositMethod && item.amountCents >= depositAmountCents)) throw new Error("Revise o valor e a forma do sinal.");
  if (!Array.isArray(body.services) || body.services.length < 1 || body.services.length > 30) throw new Error("Informe os serviços do pacote.");
  const services = body.services.map(value => {
    const item = requireObject(value);
    const description = String(item.description || "").trim();
    const valueCents = item.amountCents === null ? null : Number(item.amountCents);
    if (!description || description.length > 250 || valueCents !== null && (!Number.isSafeInteger(valueCents) || valueCents < 0 || valueCents > 100_000_000)) throw new Error("Revise os serviços e seus valores.");
    return { description, amountCents: valueCents };
  });
  return { amountCents, paymentAllocations, depositAmountCents, depositMethod: depositAmountCents ? depositMethod : "", services };
}

export async function GET(request: Request) {
  const spaceId = await clinicalSpace(request);
  if (!spaceId) return forbidden();
  const db = await readDb(spaceId);
  if (db.profile.doulaFinancialDefaults) return noStore(Response.json(db.profile.doulaFinancialDefaults));
  const latest = db.doulaContracts.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!latest) return noStore(Response.json(empty()));
  return noStore(Response.json({
    amountCents: latest.amountCents,
    paymentAllocations: latest.paymentAllocations?.length ? latest.paymentAllocations : [{ method: latest.details?.paymentMethod || "", amountCents: latest.amountCents }],
    depositAmountCents: latest.deposit?.amountCents || 0,
    depositMethod: latest.deposit?.method || "",
    services: latest.services?.length ? latest.services : [],
  } satisfies DoulaFinancialDefaults));
}

export async function PUT(request: Request) {
  const spaceId = await clinicalSpace(request);
  if (!spaceId) return forbidden();
  try {
    const defaults = parse(await request.json());
    await updateDb(spaceId, db => { db.profile.doulaFinancialDefaults = defaults; });
    return noStore(Response.json(defaults));
  } catch (error) { return errorResponse(error); }
}
