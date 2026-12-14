import { active, addDays, checkSession, dayOf, errorResponse, isInsuranceSession, minutes, readDb, requireObject, statuses, updateDb, validDate, type Block, type Config, type Session, type Status } from "../../../lib/store";
import { forbidden, getSession, isManager, physioSpace } from "../../../lib/platform";
import { normalizeClinicModules } from "../../../lib/modules";

export const runtime = "nodejs";
export async function GET(request: Request) { const spaceId = await physioSpace(request); if (!spaceId) return forbidden(); const { sessions, blocks, config, locations, services, insurances } = await readDb(spaceId); return Response.json({ sessions, blocks, config, locations, services, insurances }, { headers: { "Cache-Control": "no-store" } }); }
export async function POST(request: Request) {
  const spaceId = await physioSpace(request); if (!spaceId) return forbidden();
  try {
    const body = requireObject(await request.json());
    if (body.action === "config" && !isManager((await getSession(request))!.user.role)) return forbidden();
    const actor = await getSession(request);
    const homeCareEnabled = !!actor?.space && normalizeClinicModules(actor.space.modules).includes("home_care");
    const result = await updateDb(spaceId, db => {
      switch (body.action) {
        case "book": {
          const patientId = String(body.patientId || ""), date = String(body.date || ""), time = String(body.time || ""), notes = String(body.notes || "").trim();
          const modality = (["clinic", "home", "online"].includes(String(body.modality)) ? String(body.modality) : "clinic") as NonNullable<Session["modality"]>;
          const locationId = modality === "clinic" ? String(body.locationId || "") : "", serviceId = String(body.serviceId || ""), insurance = String(body.insurance || "").trim(), authorizationCode = String(body.authorizationCode || "").trim();
          const visitAddress = modality === "home" ? String(body.visitAddress || "").trim() : "";
          const travelFee = String(body.travelFee || "").trim();
          if (modality !== "clinic" && !homeCareEnabled) throw new Error("O módulo de atendimento domiciliar não está habilitado.");
          if (visitAddress.length > 300 || (modality === "home" && !visitAddress)) throw new Error("Informe um endereço válido para a visita.");
          if (travelFee && !/^\d{1,7}(?:[.,]\d{1,2})?$/.test(travelFee)) throw new Error("Informe a taxa de deslocamento em reais, por exemplo 20,00.");
          const travelFeeCents = travelFee ? Math.round(Number(travelFee.replace(",", ".")) * 100) : 0;
          if (notes.length > 2000) throw new Error("Observações muito longas.");
          if (authorizationCode.length > 80) throw new Error("Número da guia ou senha de autorização muito longo.");
          if (modality === "clinic" && db.locations.some(location => location.active) && !locationId) throw new Error("Selecione um local de atendimento.");
          if (db.services.some(service => service.active) && !serviceId) throw new Error("Selecione um tipo de atendimento.");
          if (db.insurances.length && !insurance) throw new Error("Selecione um convênio.");
          if (insurance && !db.insurances.includes(insurance)) throw new Error("Convênio não está cadastrado nas configurações.");
          const service = db.services.find(item => item.id === serviceId && item.active);
          if (serviceId && !service) throw new Error("Tipo de atendimento inválido.");
          if (!validDate(date) || minutes(time) < 0) throw new Error("Data ou horário inválido.");
          const weekdays = body.weekdays;
          const count = body.count === undefined ? 1 : Number(body.count);
          if (!Number.isInteger(count) || count < 1 || count > 260) throw new Error("Quantidade de sessões inválida (1 a 260).");
          if (!Array.isArray(weekdays) || !weekdays.every(d => Number.isInteger(d) && d >= 0 && d <= 6) || (count > 1 && weekdays.length === 0)) throw new Error("Selecione dias da semana válidos.");
          const days = [...new Set(weekdays as number[])];
          if (count > 1 && !days.includes(dayOf(date))) throw new Error("A data inicial deve ser um dos dias selecionados.");
          const recurrenceId = count > 1 ? crypto.randomUUID() : undefined;
          const proposed: Session[] = [];
          for (let offset = 0; proposed.length < count && offset < 7 * 260; offset++) {
            const currentDate = addDays(date, offset);
            if (count > 1 && !days.includes(dayOf(currentDate))) continue;
            const session: Session = { id: crypto.randomUUID(), patientId, date: currentDate, time, duration: service?.duration || db.config.duration, notes, status: "Agendado", recurrenceId, locationId, serviceId, insurance, authorizationCode, modality, visitAddress, travelFeeCents };
            const conflict = checkSession({ ...db, sessions: [...db.sessions, ...proposed] }, session);
            if (conflict) throw new Error(`${currentDate}: ${conflict} Nenhuma sessão foi criada.`);
            proposed.push(session);
          }
          db.sessions.push(...proposed);
          return proposed;
        }
        case "status": {
          const session = db.sessions.find(s => s.id === body.id);
          if (!session || !statuses.includes(body.status as Status)) throw new Error("Sessão ou status inválido.");
          if (db.patients.find(patient => patient.id === session.patientId)?.status === "Alta") throw new Error("Atendimentos de pacientes com alta são somente para consulta.");
          if (!active(session) && !String(body.status).startsWith("Cancelado") && body.status !== "Não Compareceu") {
            const conflict = checkSession(db, session, session.id); if (conflict) throw new Error(conflict);
          }
          session.status = body.status as Status;
          if (session.status !== "Realizado") delete session.paymentReview;
          return session;
        }
        case "authorization": {
          const session = db.sessions.find(s => s.id === body.id);
          if (!session) throw new Error("Sessão não encontrada.");
          if (db.patients.find(patient => patient.id === session.patientId)?.status === "Alta") throw new Error("Atendimentos de pacientes com alta são somente para consulta.");
          const authorizationCode = String(body.authorizationCode || "").trim();
          if (authorizationCode.length > 80) throw new Error("Número da guia ou senha de autorização muito longo.");
          if (session.authorizationCode !== authorizationCode) delete session.paymentReview;
          session.authorizationCode = authorizationCode;
          return session;
        }
        case "visitDetails": {
          const session = db.sessions.find(s => s.id === body.id);
          if (!session) throw new Error("Sessão não encontrada.");
          if (db.patients.find(patient => patient.id === session.patientId)?.status === "Alta") throw new Error("Atendimentos de pacientes com alta são somente para consulta.");
          const modality = (["clinic", "home", "online"].includes(String(body.modality)) ? String(body.modality) : "clinic") as NonNullable<Session["modality"]>;
          if (modality !== "clinic" && !homeCareEnabled) throw new Error("O módulo de atendimento domiciliar não está habilitado.");
          const locationId = modality === "clinic" ? String(body.locationId || "") : "";
          const visitAddress = modality === "home" ? String(body.visitAddress || "").trim() : "";
          const travelFee = String(body.travelFee || "").trim();
          if (modality === "clinic" && db.locations.some(location => location.active) && !db.locations.some(location => location.id === locationId && location.active)) throw new Error("Selecione um local de atendimento.");
          if (visitAddress.length > 300 || modality === "home" && !visitAddress) throw new Error("Informe um endereço válido para a visita.");
          if (travelFee && !/^\d{1,7}(?:[.,]\d{1,2})?$/.test(travelFee)) throw new Error("Informe a taxa de deslocamento em reais, por exemplo 20,00.");
          session.modality = modality;
          session.locationId = locationId;
          session.visitAddress = visitAddress;
          session.travelFeeCents = modality === "home" && travelFee ? Math.round(Number(travelFee.replace(",", ".")) * 100) : 0;
          return session;
        }
        case "paymentReview": {
          const session = db.sessions.find(s => s.id === body.id);
          if (!session) throw new Error("Sessão não encontrada.");
          if (session.status !== "Realizado" || !isInsuranceSession(session) || !session.authorizationCode?.trim()) throw new Error("A conferência exige atendimento realizado, convênio e guia preenchida.");
          const status = String(body.status || "");
          if (status === "Pendente") { delete session.paymentReview; return session; }
          if (status !== "Conferido" && status !== "Divergente") throw new Error("Situação de pagamento inválida.");
          const rawAmount = String(body.amount || "").trim();
          if (rawAmount && !/^\d{1,7}(?:,\d{1,2})?$/.test(rawAmount)) throw new Error("Informe o valor em reais, por exemplo 120,50.");
          const amount = rawAmount ? Number(rawAmount.replace(",", ".")) : null;
          session.paymentReview = { status, amountCents: amount === null ? null : Math.round(amount * 100), reviewedAt: new Date().toISOString(), reviewedBy: actor?.user.id || "" };
          return session;
        }
        case "reschedule": {
          const session = db.sessions.find(s => s.id === body.id);
          if (!session) throw new Error("Sessão não encontrada.");
          if (db.patients.find(patient => patient.id === session.patientId)?.status === "Alta") throw new Error("Atendimentos de pacientes com alta são somente para consulta.");
          const next = { ...session, date: String(body.date || ""), time: String(body.time || "") };
          const conflict = checkSession(db, next, session.id);
          if (conflict) throw new Error(conflict);
          session.date = next.date; session.time = next.time; return session;
        }
        case "block": {
          const date = String(body.date || ""), start = String(body.start || ""), end = String(body.end || ""), reason = String(body.reason || "").trim();
          if (!validDate(date) || minutes(start) < 0 || minutes(end) <= minutes(start) || !reason || reason.length > 300) throw new Error("Período ou motivo inválido.");
          if (db.sessions.some(s => active(s) && s.date === date && minutes(start) < minutes(s.time) + s.duration && minutes(end) > minutes(s.time))) throw new Error("Há sessões ativas nesse período.");
          const block: Block = { id: crypto.randomUUID(), date, start, end, reason }; db.blocks.push(block); return block;
        }
        case "unblock": {
          const index = db.blocks.findIndex(b => b.id === body.id); if (index < 0) throw new Error("Bloqueio não encontrado.");
          return db.blocks.splice(index, 1)[0];
        }
        case "config": {
          const input = requireObject(body.config);
          if (!Array.isArray(input.days) || input.days.length !== 7 || !input.days.every(d => d && typeof d.active === "boolean" && minutes(d.start) >= 0 && minutes(d.end) > minutes(d.start))) throw new Error("Expediente inválido.");
          const duration = Number(input.duration), capacity = Number(input.capacity);
          if (!Number.isInteger(duration) || duration < 15 || duration > 480 || !Number.isInteger(capacity) || capacity < 1 || capacity > 100) throw new Error("Duração ou capacidade inválida.");
          db.config = { days: input.days, duration, capacity } as Config; return db.config;
        }
        default: throw new Error("Ação desconhecida.");
      }
    });
    return Response.json(result);
  } catch (error) { return errorResponse(error); }
}
