import { readDb } from "../../../lib/store";
import { clinicalSpace, forbidden, noStore } from "../../../lib/platform";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const spaceId = await clinicalSpace(request);
  if (!spaceId) return forbidden();
  const db = await readDb(spaceId);
  const patients = new Map(db.patients.map(item => [item.id, item.name]));
  const services = new Map(db.services.map(item => [item.id, item.name]));
  const locations = new Map(db.locations.map(item => [item.id, item.name]));
  const rows = db.sessions
    .filter(item => item.status === "Realizado" || item.status.startsWith("Cancelado") || item.status === "Não Compareceu")
    .map(item => ({
      id: item.id, date: item.date, time: item.time, patientId: item.patientId,
      patientName: patients.get(item.patientId) || "Paciente não encontrado",
      status: item.status, duration: item.duration, insurance: item.insurance || "", authorizationCode: item.authorizationCode || "", paymentReview: item.paymentReview || null,
      serviceName: item.serviceId ? services.get(item.serviceId) || "Atendimento" : "",
      locationName: item.locationId ? locations.get(item.locationId) || "Local" : "",
    }))
    .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  const doctorMap = new Map<string, { name: string; patientIds: Set<string> }>();
  for (const patient of db.patients) {
    const name = patient.referringDoctor?.trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase("pt-BR");
    const current = doctorMap.get(key) || { name, patientIds: new Set<string>() };
    current.patientIds.add(patient.id);
    doctorMap.set(key, current);
  }
  const referringDoctors = [...doctorMap.values()]
    .map(item => ({ name: item.name, patientCount: item.patientIds.size }))
    .sort((a, b) => b.patientCount - a.patientCount || a.name.localeCompare(b.name, "pt-BR"));
  return noStore(Response.json({ rows, referringDoctors }));
}
