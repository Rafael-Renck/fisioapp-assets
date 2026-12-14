import { randomUUID } from "node:crypto";
import { clinicalSpace, noStore } from "../../../lib/platform";
import { readDb, updateDb, type FinanceEntry, type FinanceAccount } from "../../../lib/store";

export const runtime = "nodejs";
export async function GET(request: Request) {
  const spaceId = await clinicalSpace(request); if (!spaceId) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  const db = await readDb(spaceId), entries = [...(db.financeEntries || [])].sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  const active = entries.filter(item => item.status !== "canceled");
  const accounts = (db.financeAccounts || []).map(account => ({ ...account, currentBalanceCents: account.openingBalanceCents + active.filter(item => item.accountId === account.id && item.status === "paid").reduce((sum, item) => sum + (item.type === "receivable" ? item.amountCents : -item.amountCents), 0) }));
  return noStore(Response.json({ entries, accounts, summary: { receivable: active.filter(item => item.type === "receivable" && item.status !== "paid").reduce((sum, item) => sum + item.amountCents, 0), payable: active.filter(item => item.type === "payable" && item.status !== "paid").reduce((sum, item) => sum + item.amountCents, 0), received: active.filter(item => item.type === "receivable" && item.status === "paid").reduce((sum, item) => sum + item.amountCents, 0), paid: active.filter(item => item.type === "payable" && item.status === "paid").reduce((sum, item) => sum + item.amountCents, 0) }, patients: db.patients.filter(item => item.status !== "Arquivado").map(item => ({ id: item.id, name: item.name })) }));
}
export async function POST(request: Request) {
  const spaceId = await clinicalSpace(request); if (!spaceId) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  try {
    const body = await request.json();
    if (body.entity === "account") {
      const account: FinanceAccount = { id: randomUUID(), name: String(body.name || "").trim().slice(0, 100), type: ["bank", "cash", "professional"].includes(body.accountType) ? body.accountType : "bank", openingBalanceCents: Math.round(Number(body.openingBalance || 0) * 100), active: true, createdAt: new Date().toISOString() };
      if (!account.name || !Number.isFinite(account.openingBalanceCents)) throw new Error("Informe o nome e o saldo inicial da conta.");
      await updateDb(spaceId, db => { db.financeAccounts ||= []; db.financeAccounts.push(account); });
      return noStore(Response.json(account, { status: 201 }));
    }
    const amount = Number(body.amount), type = body.type === "payable" ? "payable" : "receivable", recurrenceFrequency = ["weekly", "monthly", "yearly"].includes(body.recurrenceFrequency) ? body.recurrenceFrequency as "weekly" | "monthly" | "yearly" : null, recurrenceCount = body.recurrenceCount ? Number(body.recurrenceCount) : undefined, recurrenceId = recurrenceFrequency ? randomUUID() : undefined;
    const item: FinanceEntry = { id: randomUUID(), type, description: String(body.description || "").trim().slice(0, 180), category: String(body.category || "Geral").trim().slice(0, 80), costCenter: String(body.costCenter || "").trim().slice(0, 80) || undefined, amountCents: Math.round(amount * 100), dueDate: String(body.dueDate || ""), status: "pending", patientId: body.patientId ? String(body.patientId) : undefined, notes: String(body.notes || "").trim().slice(0, 500), recurrence: recurrenceFrequency ? { frequency: recurrenceFrequency, totalOccurrences: Number.isInteger(recurrenceCount) && recurrenceCount! > 0 ? recurrenceCount : undefined, nextDueDate: String(body.dueDate || ""), active: true } : undefined, recurrenceId, createdAt: new Date().toISOString() };
    if (!item.description || !Number.isFinite(item.amountCents) || item.amountCents <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(item.dueDate)) throw new Error("Informe descrição, valor e vencimento válidos.");
    await updateDb(spaceId, db => { db.financeEntries ||= []; db.financeEntries.push(item); if (recurrenceFrequency) { const count = Number.isInteger(recurrenceCount) && recurrenceCount! > 1 ? Math.min(recurrenceCount! - 1, 60) : 11; let date = new Date(`${item.dueDate}T12:00:00Z`); for (let index = 0; index < count; index++) { date = new Date(date); if (recurrenceFrequency === "weekly") date.setUTCDate(date.getUTCDate() + 7); else if (recurrenceFrequency === "monthly") date.setUTCMonth(date.getUTCMonth() + 1); else date.setUTCFullYear(date.getUTCFullYear() + 1); db.financeEntries.push({ ...item, id: randomUUID(), dueDate: date.toISOString().slice(0, 10), recurrence: { ...item.recurrence!, nextDueDate: date.toISOString().slice(0, 10) } }); } } });
    return noStore(Response.json(item, { status: 201 }));
  } catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível registrar o lançamento." }, { status: 400 })); }
}
export async function PATCH(request: Request) {
  const spaceId = await clinicalSpace(request); if (!spaceId) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  try { const body = await request.json(), item = await updateDb(spaceId, db => { if (body.entity === "account") { const account = (db.financeAccounts || []).find(value => value.id === body.id); if (!account) throw new Error("Conta não encontrada."); if (body.action === "toggle") account.active = !account.active; else throw new Error("Ação da conta inválida."); return account; } const entry = (db.financeEntries || []).find(value => value.id === body.id); if (!entry) throw new Error("Lançamento não encontrado."); if (body.action === "cancel") entry.status = "canceled"; else if (body.action === "pay") { entry.status = "paid"; entry.paidAt = new Date().toISOString(); } else if (body.action === "pause_recurrence" || body.action === "resume_recurrence") { if (!entry.recurrenceId) throw new Error("Este lançamento não possui recorrência."); const active = body.action === "resume_recurrence"; db.financeEntries.filter(value => value.recurrenceId === entry.recurrenceId).forEach(value => { if (value.recurrence) value.recurrence.active = active; }); entry.recurrence = entry.recurrence ? { ...entry.recurrence, active } : entry.recurrence; } else throw new Error("Ação financeira inválida."); return entry; }); return noStore(Response.json(item)); }
  catch (error) { return noStore(Response.json({ error: error instanceof Error ? error.message : "Não foi possível atualizar o lançamento." }, { status: 400 })); }
}
