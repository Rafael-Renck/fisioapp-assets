import { randomUUID } from "node:crypto";
import { clinicalSpace, forbidden, noStore } from "../../../../lib/platform";
import { readDb, updateDb, type TissOperator } from "../../../../lib/store";

export const runtime = "nodejs";
export async function GET(request: Request) { const spaceId = await clinicalSpace(request); if (!spaceId) return forbidden(); const db = await readDb(spaceId); return noStore(Response.json({ operators: db.tissOperators || [] })); }
export async function POST(request: Request) {
  const spaceId = await clinicalSpace(request); if (!spaceId) return forbidden();
  try {
    const body = await request.json();
    const communicationVersion = ["04.03.00", "04.02.00", "04.01.00"].includes(body.communicationVersion) ? body.communicationVersion as TissOperator["communicationVersion"] : "04.03.00";
    const operator: TissOperator = { id: randomUUID(), name: String(body.name || "").trim(), registrationAns: String(body.registrationAns || "").trim(), cnpj: String(body.cnpj || "").trim(), providerCode: String(body.providerCode || "").trim(), portalUrl: String(body.portalUrl || "").trim(), endpointUrl: String(body.endpointUrl || "").trim(), username: String(body.username || "").trim(), certificateName: "", certificateExpiresAt: "", communicationVersion, active: true, notes: String(body.notes || "").trim().slice(0, 500), createdAt: new Date().toISOString() };
    if (!operator.name || !operator.registrationAns || !operator.cnpj || !operator.providerCode) throw new Error("Informe nome, registro ANS, CNPJ e código do prestador.");
    await updateDb(spaceId, db => { db.tissOperators ||= []; db.tissOperators.push(operator); });
    return noStore(Response.json(operator, { status: 201 }));
  } catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível cadastrar a operadora." }, { status: 400 })); }
}
export async function PATCH(request: Request) { const spaceId = await clinicalSpace(request); if (!spaceId) return forbidden(); const body = await request.json(); const operator = await updateDb(spaceId, db => { const item = (db.tissOperators || []).find(value => value.id === body.id); if (!item) throw new Error("Operadora não encontrada."); if (body.action === "toggle") item.active = !item.active; return item; }); return noStore(Response.json(operator)); }
