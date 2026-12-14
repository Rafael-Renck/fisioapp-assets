import { forbidden, physioSpace } from "../../../../lib/platform";
import { errorResponse, requireObject } from "../../../../lib/store";

export const runtime = "nodejs";

type PeliasResponse = { features?: Array<{ geometry?: { coordinates?: [number, number] }; properties?: { label?: string } }> };
type DirectionsResponse = { routes?: Array<{ summary?: { distance?: number; duration?: number } }> };

export async function POST(request: Request) {
  if (!await physioSpace(request)) return forbidden();
  try {
    const apiKey = process.env.OPENROUTESERVICE_API_KEY?.trim();
    if (!apiKey) return Response.json({ error: "O cálculo de distância ainda não foi configurado." }, { status: 503 });

    const body = requireObject(await request.json());
    const latitude = Number(body.latitude), longitude = Number(body.longitude);
    const address = String(body.address || "").trim();
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new Error("Não foi possível identificar sua localização atual.");
    if (address.length < 8 || address.length > 300) throw new Error("Informe o endereço completo da visita.");

    const headers = { Authorization: apiKey, Accept: "application/json" };
    const geocodeUrl = new URL("https://api.heigit.org/pelias/v1/search");
    geocodeUrl.searchParams.set("text", address);
    geocodeUrl.searchParams.set("size", "1");
    geocodeUrl.searchParams.set("boundary.country", "BR");
    const geocodeResponse = await fetch(geocodeUrl, { headers, cache: "no-store" });
    const geocode = await geocodeResponse.json().catch(() => null) as PeliasResponse | null;
    const destination = geocode?.features?.[0];
    const coordinates = destination?.geometry?.coordinates;
    if (!geocodeResponse.ok || !coordinates || coordinates.length !== 2) throw new Error("Não encontramos esse endereço. Inclua número, bairro, cidade, UF e CEP.");

    const directionsResponse = await fetch("https://api.heigit.org/openrouteservice/v2/directions/driving-car", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ coordinates: [[longitude, latitude], coordinates], instructions: false }),
      cache: "no-store",
    });
    const directions = await directionsResponse.json().catch(() => null) as DirectionsResponse | null;
    const summary = directions?.routes?.[0]?.summary;
    if (!directionsResponse.ok || !summary || !Number.isFinite(summary.distance) || !Number.isFinite(summary.duration)) throw new Error("Não foi possível calcular uma rota até esse endereço.");

    return Response.json({
      distanceMeters: Math.round(summary.distance!),
      durationSeconds: Math.round(summary.duration!),
      destinationLabel: destination?.properties?.label || address,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return errorResponse(error); }
}
