import { randomUUID } from "node:crypto";
import { clinicalSpace, forbidden, noStore } from "../../../lib/platform";
import { errorResponse, readDb, requireObject, updateDb, validDate, type FiscalConfig, type FiscalDocument } from "../../../lib/store";

export const runtime = "nodejs";
const fiscalEnabled = () => process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ENABLE_FISCAL === "true";
const unavailable = () => noStore(Response.json({ error: "Módulo fiscal indisponível." }, { status: 404 }));

function text(value: unknown, limit: number) { return String(value || "").trim().slice(0, limit); }
function cleanTaxId(value: unknown) { return text(value, 20).replace(/[^0-9]/g, ""); }
function buildPending(db: Awaited<ReturnType<typeof readDb>>) {
  const documented = new Set(db.fiscalDocuments.filter(item => item.status !== "canceled" && item.sourceId).map(item => `${item.sourceType}:${item.sourceId}`));
  const pending: Array<{ sourceType: FiscalDocument["sourceType"]; sourceId: string; patientId: string; patientName: string; date: string; description: string; amountCents: number; paymentConfirmed: boolean; suggestedKind: FiscalDocument["kind"] }> = [];
  for (const session of db.sessions) {
    const insurance = session.insurance?.trim().toLocaleLowerCase("pt-BR");
    if (session.status !== "Realizado" || insurance !== "particular" || documented.has(`session:${session.id}`)) continue;
    const patient = db.patients.find(item => item.id === session.patientId), service = db.services.find(item => item.id === session.serviceId);
    if (!patient) continue;
    pending.push({ sourceType: "session", sourceId: session.id, patientId: patient.id, patientName: patient.name, date: session.date, description: service?.name || "Atendimento fisioterapêutico", amountCents: db.insuranceSessionValues[session.insurance || "Particular"] || 0, paymentConfirmed: false, suggestedKind: db.fiscalConfig.taxpayerType === "individual" ? "receita_saude" : "nfse" });
  }
  for (const contract of db.doulaContracts) {
    const patient = db.patients.find(item => item.id === contract.patientId); if (!patient) continue;
    if (contract.deposit?.paidAt && !documented.has(`doula_deposit:${contract.id}:deposit`)) pending.push({ sourceType: "doula_deposit", sourceId: `${contract.id}:deposit`, patientId: patient.id, patientName: patient.name, date: contract.deposit.paidAt.slice(0, 10), description: `Sinal — ${contract.title}`, amountCents: contract.deposit.amountCents, paymentConfirmed: true, suggestedKind: "internal_receipt" });
    for (const installment of contract.installments) if (installment.paidAt && !documented.has(`doula_installment:${installment.id}`)) pending.push({ sourceType: "doula_installment", sourceId: installment.id, patientId: patient.id, patientName: patient.name, date: installment.paidAt.slice(0, 10), description: `Parcela — ${contract.title}`, amountCents: installment.amountCents, paymentConfirmed: true, suggestedKind: "internal_receipt" });
  }
  return pending.sort((a, b) => b.date.localeCompare(a.date));
}

export async function GET(request: Request) {
  if (!fiscalEnabled()) return unavailable();
  const spaceId = await clinicalSpace(request); if (!spaceId) return forbidden();
  const db = await readDb(spaceId), pending = buildPending(db);
  return noStore(Response.json({ config: db.fiscalConfig, documents: [...db.fiscalDocuments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), pending, patients: db.patients.map(item => ({ id: item.id, name: item.name })), summary: { issuedCents: db.fiscalDocuments.filter(item => item.status === "issued").reduce((sum, item) => sum + item.amountCents, 0), issued: db.fiscalDocuments.filter(item => item.status === "issued").length, drafts: db.fiscalDocuments.filter(item => item.status === "draft").length, pending: pending.length } }));
}

export async function PUT(request: Request) {
  if (!fiscalEnabled()) return unavailable();
  const spaceId = await clinicalSpace(request); if (!spaceId) return forbidden();
  try {
    const body = requireObject(await request.json()), taxpayerType = body.taxpayerType === "company" ? "company" : "individual";
    const config: FiscalConfig = { taxpayerType, legalName: text(body.legalName, 160), taxId: cleanTaxId(body.taxId), municipalRegistration: text(body.municipalRegistration, 60), municipality: text(body.municipality, 120), serviceCode: text(body.serviceCode, 80), taxRegime: text(body.taxRegime, 120) };
    if (config.taxId && ![11, 14].includes(config.taxId.length)) throw new Error("Informe um CPF ou CNPJ válido para o teste.");
    await updateDb(spaceId, db => { db.fiscalConfig = config; });
    return noStore(Response.json({ config }));
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  if (!fiscalEnabled()) return unavailable();
  const spaceId = await clinicalSpace(request); if (!spaceId) return forbidden();
  try {
    const body = requireObject(await request.json()), action = text(body.action, 30);
    if (action === "cancel") {
      const document = await updateDb(spaceId, db => { const item = db.fiscalDocuments.find(value => value.id === body.id); if (!item) throw new Error("Documento não encontrado."); item.status = "canceled"; return item; });
      return noStore(Response.json(document));
    }
    if (action !== "create") throw new Error("Ação fiscal inválida.");
    const kind = body.kind === "receita_saude" ? "receita_saude" : body.kind === "nfse" ? "nfse" : "internal_receipt";
    const patientId = text(body.patientId, 80), sourceType = ["session", "doula_deposit", "doula_installment", "manual"].includes(String(body.sourceType)) ? body.sourceType as FiscalDocument["sourceType"] : "manual";
    const sourceId = text(body.sourceId, 120), description = text(body.description, 500), patientTaxId = cleanTaxId(body.patientTaxId), issueDate = text(body.issueDate, 10), externalNumber = text(body.externalNumber, 120), amountCents = Math.round(Number(body.amount) * 100);
    if (!patientId || !description || !validDate(issueDate) || !Number.isSafeInteger(amountCents) || amountCents <= 0 || amountCents > 100_000_000) throw new Error("Revise paciente, descrição, data e valor.");
    if (patientTaxId && patientTaxId.length !== 11) throw new Error("O CPF da paciente precisa ter 11 números.");
    const document = await updateDb(spaceId, db => {
      const patient = db.patients.find(item => item.id === patientId); if (!patient) throw new Error("Paciente não encontrado.");
      if (sourceId && db.fiscalDocuments.some(item => item.status !== "canceled" && item.sourceType === sourceType && item.sourceId === sourceId)) throw new Error("Este recebimento já possui um documento fiscal vinculado.");
      const status: FiscalDocument["status"] = kind === "internal_receipt" || externalNumber ? "issued" : "draft";
      const item: FiscalDocument = { id: randomUUID(), kind, status, testMode: true, patientId, patientName: patient.name, patientTaxId, sourceType, sourceId, description, amountCents, issueDate, externalNumber, createdAt: new Date().toISOString() };
      db.fiscalDocuments.push(item); return item;
    });
    return noStore(Response.json(document, { status: 201 }));
  } catch (error) { return errorResponse(error); }
}
