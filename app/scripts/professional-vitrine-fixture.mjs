/** Isolated local development fixture. Refuses to open an existing database or a hosted deployment. */
import assert from "node:assert/strict";
import { createHash, randomBytes, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import Database from "better-sqlite3";

assert(!process.env.VERCEL && !process.env.SUPABASE_DATABASE_URL, "Use apenas banco local descartável");
const dir = resolve(process.env.FISIOAPP_DATA_DIR || ".");
assert(dir.startsWith(join(tmpdir(), "fisioapp-vitrine-qa-")) && !existsSync(join(dir, "fisioapp.sqlite")), "Escolha um diretório temporário novo /tmp/fisioapp-vitrine-qa-*.");
mkdirSync(dir, { recursive: true, mode: 0o700 });
const db = new Database(join(dir, "fisioapp.sqlite"));
db.exec("create table documents(key TEXT PRIMARY KEY, value TEXT NOT NULL, version INTEGER NOT NULL, updated_at TEXT NOT NULL)");
const insert = db.prepare("insert into documents values (?, ?, 0, ?)");
const put = (key, data) => insert.run(key, JSON.stringify(data), new Date().toISOString());
const day = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date());
const tomorrow = new Date(new Date(day + "T12:00:00Z").valueOf() + 86400000).toISOString().slice(0, 10);
const demos = [
  { id: "a".repeat(32), slug: "vitrine-fisio-doula-teste", name: "Cecília Exemplo", specialty: "Fisioterapia pélvica e doulagem", operationType: "consultorio", service: "Fisioterapia pélvica" },
  { id: "b".repeat(32), slug: "vitrine-pilates-teste", name: "Studio Movimento Exemplo", specialty: "Studio de Pilates", operationType: "clinica", service: "Pilates" },
];
const users = demos.map((d, i) => ({ id: String(i + 1), name: d.name, email: `teste${i}@example.test`, role: "physio", spaceId: d.id, active: true, salt: "qa-synthetic", passwordHash: scryptSync("QA-ficticio-FisioApp-2026", "qa-synthetic", 64).toString("hex") }));
const tokens = users.map(() => randomBytes(32).toString("hex"));
put("platform", { users, spaces: demos.map(d => ({ id: d.id, name: d.name, operationType: d.operationType, plan: "Teste", status: "active", createdAt: new Date().toISOString(), modules: ["agenda","requests","home_care","pilates"] })), sessions: users.map((u, i) => ({ userId: u.id, tokenHash: createHash("sha256").update(tokens[i]).digest("hex"), expiresAt: Date.now() + 86_400_000 })) });
for (const d of demos) {
  put(`space:${d.id}`, {
    profile: { displayName: d.name, registration: "", phone: "PRIVADO-NAO-EXIBIR", email: "privado@example.test", pixKey: "PIX-NAO-EXIBIR", signatureImage: "ASSINATURA-NAO-EXIBIR" },
    publicProfile: { enabled: true, slug: d.slug, specialty: d.specialty, city: "Recife", bio: "Perfil fictício para testar o FisioApp.", whatsapp: "", serviceIds: ["active"], locationIds: ["commercial"], profilePhoto: "", galleryImages: [], allowIndexing: false },
    services: [{ id:"active", name: d.service, duration: 50, active: true }, { id:"hidden", name:"SERVICO-NAO-EXIBIR", duration: 60, active: true }],
    locations: [{ id:"commercial", name:"Unidade demonstrativa", address:"Avenida Exemplo, 10", active:true }, { id:"private", name:"LOCAL-NAO-EXIBIR", address:"ENDERECO-NAO-EXIBIR", active:true }],
    patients: [{ id:"private-patient", name:"PACIENTE-NAO-EXIBIR" }],
    config: { days: Array.from({ length:7 }, () => ({active:true, start:"09:00", end:"13:00"})), duration:60, capacity:1 },
    blocks: [{ id:"blocked", date:tomorrow, start:"10:00", end:"11:00", reason:"MOTIVO-NAO-EXIBIR" }],
    sessions: [{ id:"occupied", date:tomorrow, time:"09:00", duration:50, status:"Agendado", patientId:"private-patient", visitAddress:"DOMICILIO-NAO-EXIBIR" }],
  });
}
db.close();
writeFileSync(join(dir, "fixture.json"), JSON.stringify({ demos, tokens, tomorrow }), {mode:0o600});
console.log("Dois perfis sintéticos preparados em banco local descartável.");
