import { clinicalSpace, forbidden, noStore } from "../../../../../lib/platform";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const spaceId = await clinicalSpace(request);
  if (!spaceId) return forbidden();
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim() || "";
  if (query.length < 2) return noStore(Response.json({ results: [] }));
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const source = searchParams.get("source") || "tuss-22";
  const url = "https://consulta-ocl.apps.sa-1a.mendixcloud.com/rest/oclservice/ANS/concepts/" + encodeURIComponent(source) + "?page=" + page + "&q=" + encodeURIComponent(query);
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("A consulta da ANS está indisponível no momento.");
    const payload = await response.json();
    const results = Array.isArray(payload) ? payload.map(item => ({ code: String(item.code || item.id || ""), description: String(item.display_name || item.name || ""), source })).filter(item => item.code && item.description) : [];
    return noStore(Response.json({ results }));
  } catch (error) {
    return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível consultar a ANS." }, { status: 502 }));
  }
}
