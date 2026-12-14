import { randomUUID } from "node:crypto";
import { clinicalSpace, forbidden, noStore } from "../../../../lib/platform";
import { readDb, updateDb, type TussProcedure } from "../../../../lib/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const spaceId = await clinicalSpace(request);
  if (!spaceId) return forbidden();
  const db = await readDb(spaceId);
  return noStore(Response.json({ procedures: db.tussProcedures || [] }));
}

export async function POST(request: Request) {
  const spaceId = await clinicalSpace(request);
  if (!spaceId) return forbidden();
  try {
    const body = await request.json();
    const procedure: TussProcedure = { codeType: body.codeType === "proprietary" ? "proprietary" : "tuss", id: randomUUID(), code: String(body.code || "").trim(), description: String(body.description || "").trim(), category: String(body.category || "").trim(), cbo: String(body.cbo || "").trim(), unitAmountCents: Math.round(Number(body.unitAmount || 0) * 100), active: true, notes: String(body.notes || "").trim().slice(0, 500), createdAt: new Date().toISOString() };
    if (!procedure.code || !procedure.description) throw new Error("Informe o código e a descrição do procedimento.");
    const duplicate = (await readDb(spaceId)).tussProcedures.some(item => item.code === procedure.code);
    if (duplicate) throw new Error("Já existe um procedimento com esse código.");
    await updateDb(spaceId, db => { db.tussProcedures ||= []; db.tussProcedures.unshift(procedure); });
    return noStore(Response.json(procedure, { status: 201 }));
  } catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível cadastrar o procedimento." }, { status: 400 })); }
}

export async function PATCH(request: Request) {
  const spaceId = await clinicalSpace(request);
  if (!spaceId) return forbidden();
  try {
    const body = await request.json();
    const procedure = await updateDb(spaceId, db => {
      const item = (db.tussProcedures || []).find(value => value.id === body.id);
      if (!item) throw new Error("Procedimento não encontrado.");
      if (body.action === "toggle") item.active = !item.active;
      if (body.action === "update") { item.description = String(body.description ?? item.description).trim(); item.category = String(body.category ?? item.category).trim(); item.cbo = String(body.cbo ?? item.cbo).trim(); item.unitAmountCents = Math.round(Number(body.unitAmount ?? item.unitAmountCents / 100) * 100); item.notes = String(body.notes ?? item.notes).trim().slice(0, 500); }
      return item;
    });
    return noStore(Response.json(procedure));
  } catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível atualizar o procedimento." }, { status: 400 })); }
}
