import { clinicalSpace, forbidden, noStore } from "../../../../lib/platform";
import { errorResponse, readDb, requireObject, updateDb, type DoulaProfessionalDefaults } from "../../../../lib/store";

export const runtime = "nodejs";

const limits: Record<keyof DoulaProfessionalDefaults, number> = {
  doulaName: 120, doulaCpf: 20, doulaRg: 30, doulaAddress: 250, doulaPhone: 30, doulaEmail: 254,
  backupName: 120, backupPhone: 30, city: 100,
};

const empty = (): DoulaProfessionalDefaults => ({ doulaName: "", doulaCpf: "", doulaRg: "", doulaAddress: "", doulaPhone: "", doulaEmail: "", backupName: "", backupPhone: "", city: "" });

function parse(value: unknown) {
  const body = requireObject(value);
  const result = empty();
  for (const [key, limit] of Object.entries(limits) as [keyof DoulaProfessionalDefaults, number][]) {
    if (typeof body[key] !== "string" || body[key].trim().length > limit) throw new Error(`Campo ${key} inválido.`);
    result[key] = body[key].trim();
  }
  if (!result.doulaName) throw new Error("Informe o nome da doula.");
  if (result.doulaEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.doulaEmail)) throw new Error("Informe um e-mail válido.");
  return result;
}

export async function GET(request: Request) {
  const spaceId = await clinicalSpace(request);
  if (!spaceId) return forbidden();
  const db = await readDb(spaceId);
  if (db.profile.doulaDefaults) return noStore(Response.json(db.profile.doulaDefaults));
  const latest = db.doulaContracts.filter(item => item.details).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.details;
  if (!latest) return noStore(Response.json(empty()));
  return noStore(Response.json(Object.fromEntries(Object.keys(limits).map(key => [key, String(latest[key as keyof typeof latest] || "")]))) );
}

export async function PUT(request: Request) {
  const spaceId = await clinicalSpace(request);
  if (!spaceId) return forbidden();
  try {
    const defaults = parse(await request.json());
    await updateDb(spaceId, db => { db.profile.doulaDefaults = defaults; });
    return noStore(Response.json(defaults));
  } catch (error) { return errorResponse(error); }
}
