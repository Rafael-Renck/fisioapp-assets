import { clinicalSpace, forbidden, noStore } from "../../../../lib/platform";
import { readDb, updateDb } from "../../../../lib/store";

export const runtime = "nodejs";
export async function GET(request: Request) { const spaceId = await clinicalSpace(request); if (!spaceId) return forbidden(); const db = await readDb(spaceId); return noStore(Response.json({ provider: db.tissProvider })); }
export async function PUT(request: Request) {
  const spaceId = await clinicalSpace(request); if (!spaceId) return forbidden();
  try { const body = await request.json(); const provider = await updateDb(spaceId, db => { db.tissProvider = { ...db.tissProvider, ...Object.fromEntries(Object.entries(body).map(([key, value]) => [key, String(value || "").trim()])), providerType: body.providerType === "individual" ? "individual" : "company", updatedAt: new Date().toISOString() }; if (!db.tissProvider.legalName || !db.tissProvider.taxId || !db.tissProvider.city || !db.tissProvider.state) throw new Error("Preencha razão social, CPF/CNPJ, município e UF."); return db.tissProvider; }); return noStore(Response.json({ provider })); }
  catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível salvar o cadastro TISS." }, { status: 400 })); }
}
