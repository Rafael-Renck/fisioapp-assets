import { addDays, checkSession, errorResponse, readDb, requireObject, updateDb, validDate, type PilatesAttendance, type PilatesClass, type PilatesPlan, type PilatesStudent, type Session } from "../../../lib/store";
import { forbidden, getSession, isManager, licensedModuleSpace } from "../../../lib/platform";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const spaceId = await licensedModuleSpace(request, "pilates");
  if (!spaceId) return forbidden();
  const db = await readDb(spaceId);
  const equipment = ((db as typeof db & { pilatesEquipment?: unknown[] }).pilatesEquipment || []) as unknown[];
  const totalMarked = db.pilatesAttendance.length;
  const summary = { activeStudents: db.pilatesStudents.filter(item => item.active).length, activeClasses: db.pilatesClasses.filter(item => item.active).length, expectedCapacity: db.pilatesClasses.filter(item => item.active).reduce((sum, item) => sum + item.capacity, 0), attendanceRate: totalMarked ? Math.round(db.pilatesAttendance.filter(item => item.status === "presente" || item.status === "reposicao").length / totalMarked * 100) : 0, absences: db.pilatesAttendance.filter(item => item.status === "falta").length, makeups: db.pilatesAttendance.filter(item => item.status === "reposicao").length };
  return Response.json({ students: db.pilatesStudents, classes: db.pilatesClasses, attendance: db.pilatesAttendance, plans: db.pilatesPlans, evolution: (db as typeof db & { pilatesEvolution?: unknown[] }).pilatesEvolution || [], equipment, summary }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const spaceId = await licensedModuleSpace(request, "pilates");
  if (!spaceId) return forbidden();
  try {
    const actor = await getSession(request);
    const body = requireObject(await request.json());
    const action = String(body.action || "");
    if (["student", "class", "attendance", "evolution", "equipment", "plan", "assignPlan", "recurrence"].includes(action) && !isManager(actor?.user.role || "staff")) return forbidden();
    const result = await updateDb(spaceId, db => {
      if (action === "student") {
        const patientId = String(body.patientId || "");
        if (!db.patients.some(patient => patient.id === patientId)) throw new Error("Aluno não encontrado no cadastro de pacientes.");
        if (db.pilatesStudents.some(student => student.patientId === patientId)) throw new Error("Este aluno já está cadastrado no Studio.");
        const student: PilatesStudent = { id: crypto.randomUUID(), patientId, active: true, classIds: [], startedAt: new Date().toISOString(), notes: String(body.notes || "").trim() };
        db.pilatesStudents.push(student); return student;
      }
      if (action === "class") {
        const capacity = Number(body.capacity), duration = Number(body.duration), rawSlots = Array.isArray(body.slots) ? body.slots : [{ weekday: body.weekday, startTime: body.startTime }];
        const slots = rawSlots.map((slot: unknown) => { const item = slot as Record<string, unknown>; return { weekday: Number(item.weekday), startTime: String(item.startTime || "") }; });
        if (!String(body.name || "").trim() || !slots.length || slots.some(slot => !Number.isInteger(slot.weekday) || slot.weekday < 0 || slot.weekday > 6 || !/^\d{2}:\d{2}$/.test(slot.startTime)) || !Number.isInteger(capacity) || capacity < 1 || capacity > 100 || !Number.isInteger(duration) || duration < 15 || duration > 480) throw new Error("Informe nome, dias, horários, duração e capacidade válidos.");
        const item: PilatesClass = { id: crypto.randomUUID(), name: String(body.name).trim().slice(0, 120), slots, weekday: slots[0].weekday, startTime: slots[0].startTime, duration, capacity, active: true, professionalId: String(body.professionalId || "") || undefined, roomId: String(body.roomId || "") || undefined };
        db.pilatesClasses.push(item); return item;
      }
      if (action === "attendance") {
        const classId = String(body.classId || ""), studentId = String(body.studentId || ""), date = String(body.date || ""), status = String(body.status || "");
        if (!db.pilatesClasses.some(item => item.id === classId) || !db.pilatesStudents.some(item => item.id === studentId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !["presente", "falta", "reposicao", "cancelada"].includes(status)) throw new Error("Presença inválida.");
        const existing = db.pilatesAttendance.find(item => item.classId === classId && item.studentId === studentId && item.date === date);
        if (existing) { existing.status = status as PilatesAttendance["status"]; existing.notes = String(body.notes || "").trim(); return existing; }
        const item: PilatesAttendance = { id: crypto.randomUUID(), classId, studentId, date, status: status as PilatesAttendance["status"], notes: String(body.notes || "").trim() };
        db.pilatesAttendance.push(item); return item;
      }
      if (action === "evolution") {
        const store = db as typeof db & { pilatesEvolution?: Array<Record<string, string>> }; store.pilatesEvolution ||= [];
        const item = { id: crypto.randomUUID(), studentId: String(body.studentId || ""), date: String(body.date || ""), level: String(body.level || ""), mobility: String(body.mobility || ""), strength: String(body.strength || ""), pain: String(body.pain || ""), exercises: String(body.exercises || ""), response: String(body.response || ""), nextProgression: String(body.nextProgression || ""), notes: String(body.notes || ""), createdAt: new Date().toISOString() };
        if (!store.pilatesStudents?.some(student => student.id === item.studentId) || !validDate(item.date)) throw new Error("Informe aluno e data válidos."); store.pilatesEvolution.push(item); return item;
      }
      if (action === "plan") {
        const name = String(body.name || "").trim(), sessionsPerWeek = Number(body.sessionsPerWeek), monthlyAmount = String(body.monthlyAmount || "").replace(",", ".");
        const amount = Number(monthlyAmount);
        if (!name || name.length > 120 || !Number.isInteger(sessionsPerWeek) || sessionsPerWeek < 1 || sessionsPerWeek > 7 || !Number.isFinite(amount) || amount < 0 || amount > 100000) throw new Error("Dados do plano inválidos.");
        const item: PilatesPlan = { id: crypto.randomUUID(), name, sessionsPerWeek, monthlyAmountCents: Math.round(amount * 100), active: true, createdAt: new Date().toISOString() };
        db.pilatesPlans.push(item); return item;
      }
      if (action === "assignPlan") {
        const student = db.pilatesStudents.find(item => item.id === String(body.studentId || ""));
        const plan = db.pilatesPlans.find(item => item.id === String(body.planId || "") && item.active);
        if (!student || !plan) throw new Error("Aluno ou plano inválido.");
        student.planId = plan.id;
        return student;
      }
      if (action === "recurrence") {
        const classItem = db.pilatesClasses.find(item => item.id === String(body.classId || ""));
        const startDate = String(body.startDate || ""), weeks = Number(body.weeks), studentIds = Array.isArray(body.studentIds) ? body.studentIds.map(String) : [];
        if (!classItem || !validDate(startDate) || !Number.isInteger(weeks) || weeks < 1 || weeks > 52 || !studentIds.length) throw new Error("Informe turma, data, duração e alunos da recorrência.");
        const students = db.pilatesStudents.filter(student => student.active && studentIds.includes(student.id));
        if (!students.length || students.length > classItem.capacity) throw new Error("A quantidade de alunos excede a capacidade da turma.");
        const created: Session[] = [];
        const slots = classItem.slots?.length ? classItem.slots : [{ weekday: classItem.weekday ?? 0, startTime: classItem.startTime || "08:00" }];
        const firstDay = new Date(`${startDate}T12:00:00Z`).getUTCDay();
        for (let week = 0; week < weeks; week++) for (const slot of slots) {
          const offset = (slot.weekday - firstDay + 7) % 7;
          const date = addDays(startDate, week * 7 + offset);
          for (const student of students) {
            const session: Session = { id: crypto.randomUUID(), patientId: db.patients.find(patient => patient.id === student.patientId)?.id || "", date, time: slot.startTime, duration: classItem.duration, notes: `Turma de Pilates: ${classItem.name}`, status: "Agendado", recurrenceId: `pilates-${classItem.id}-${startDate}`, modality: "clinic" };
            if (!session.patientId || checkSession({ ...db, sessions: [...db.sessions, ...created] }, session)) throw new Error(`Conflito encontrado em ${date} às ${slot.startTime}. Nenhuma aula foi criada.`);
            created.push(session);
          }
        }
        db.sessions.push(...created); return { created: created.length, recurrenceId: created[0]?.recurrenceId };
      }
      if (action === "equipment") {
        const name = String(body.name || "").trim(), category = String(body.category || "").trim(), quantity = Number(body.quantity);
        if (!name || name.length > 120 || !category || category.length > 80 || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new Error("Dados do equipamento inválidos.");
        const target = db as typeof db & { pilatesEquipment?: unknown[] };
        target.pilatesEquipment ||= [];
        const item = { id: crypto.randomUUID(), name, category, quantity, roomId: String(body.roomId || "") || undefined, active: true, notes: String(body.notes || "").trim().slice(0, 500) };
        target.pilatesEquipment.push(item); return item;
      }
      throw new Error("Ação do Pilates desconhecida.");
    });
    return Response.json(result, { status: action === "student" || action === "class" ? 201 : 200 });
  } catch (error) { return errorResponse(error); }
}
