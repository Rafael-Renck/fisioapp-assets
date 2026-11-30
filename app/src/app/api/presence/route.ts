import { noStore, updatePresence } from "../../../lib/platform";

export const runtime = "nodejs";
const features: Record<string, string> = { agenda: "Agenda", pacientes: "Pacientes", prontuarios: "Prontuários", doulagem: "Doulagem", marketing: "Marketing", solicitacoes: "Solicitações", fiscal: "Fiscal", relatorios: "Relatórios", configuracoes: "Configurações", assinatura: "Assinatura" };
export async function POST(request: Request) {
  try {
    const body = await request.json(), path = String(body.path || "/").slice(0, 180), first = path.split("/").filter(Boolean)[0] || "inicio";
    await updatePresence(request, path, features[first] || (first === "inicio" ? "Início" : "Outros"));
    return noStore(Response.json({ ok: true }));
  } catch { return noStore(Response.json({ error: "Não foi possível atualizar a presença." }, { status: 400 })); }
}
