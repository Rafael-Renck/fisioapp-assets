import { addDays, agendaConflict, dayOf, minutes, validDate, type Database } from "./store";
export type PublicSlot = { date: string; time: string };
const dateTime = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function localClock(now: Date) {
  const t = Object.fromEntries(dateTime.formatToParts(now).map(part => [part.type, part.value]));
  return { date: `${t.year}-${t.month}-${t.day}`, time: `${t.hour}:${t.minute}` };
}
export function publicService(db: Database, id: string) {
  return db.services.find(s => s.id === id && s.active && db.publicProfile.serviceIds.includes(s.id));
}
function eligibleDuration(db: Database, id: string) {
  if (id) return publicService(db, id)?.duration || 0;
  return db.services.some(service => service.active) ? 0 : db.config.duration;
}
function sameGrid(db: Database, slot: PublicSlot, duration: number, now: Date) {
  if (!validDate(slot.date) || minutes(slot.time) < 0 || !Number.isInteger(duration) || duration < 15 || duration > 480) return false;
  const clock = localClock(now), day = db.config.days[dayOf(slot.date)];
  if (!day?.active || slot.date < clock.date || slot.date > addDays(clock.date, 6) || (slot.date === clock.date && slot.time <= clock.time)) return false;
  const start = minutes(day.start), interval = db.config.duration;
  return start >= 0 && Number.isInteger(interval) && interval >= 15 && interval <= 480 && minutes(slot.time) >= start && minutes(slot.time) + Math.max(interval, duration) <= minutes(day.end) && (minutes(slot.time) - start) % interval === 0 && !agendaConflict(db, { ...slot, duration });
}
export function publicSlotAvailable(db: Database, slot: PublicSlot, serviceId = "", now = new Date()) {
  return sameGrid(db, slot, eligibleDuration(db, serviceId), now);
}
export function publicSlots(db: Database, serviceId = "", now = new Date()): PublicSlot[] {
  const duration = eligibleDuration(db, serviceId), interval = db.config.duration, today = localClock(now).date;
  if (!Number.isInteger(duration) || duration < 15 || duration > 480 || !Number.isInteger(interval) || interval < 15 || interval > 480) return [];
  const result: PublicSlot[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const date = addDays(today, offset), day = db.config.days[dayOf(date)];
    if (!day?.active || minutes(day.start) < 0) continue;
    for (let min = minutes(day.start); min + Math.max(duration, interval) <= minutes(day.end); min += interval) {
      const time = `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
      if (sameGrid(db, { date, time }, duration, now)) result.push({ date, time });
    }
  }
  return result;
}
