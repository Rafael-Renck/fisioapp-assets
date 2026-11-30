export const CLINIC_MODULES = [
  { id: "patients", label: "Pacientes e prontuários", description: "Cadastros, histórico clínico e documentos" },
  { id: "agenda", label: "Agenda", description: "Atendimentos, horários e confirmações" },
  { id: "doulagem", label: "Doulagem", description: "Contratos, pagamentos e acompanhamento" },
  { id: "marketing", label: "Marketing", description: "Conteúdo e sugestões com a Luma" },
  { id: "requests", label: "Solicitações", description: "Pedidos de novos atendimentos" },
  { id: "reports", label: "Relatórios", description: "Indicadores do consultório" },
] as const;

export type ClinicModule = typeof CLINIC_MODULES[number]["id"];
export const ALL_CLINIC_MODULES = CLINIC_MODULES.map(module => module.id);

export function normalizeClinicModules(value: unknown): ClinicModule[] {
  if (!Array.isArray(value)) return [...ALL_CLINIC_MODULES];
  const selected = new Set(value.map(String));
  return ALL_CLINIC_MODULES.filter(module => selected.has(module));
}

export function moduleForPath(path: string): ClinicModule | null {
  if (path === "/pacientes" || path.startsWith("/pacientes/") || path === "/prontuarios") return "patients";
  if (path === "/agenda" || path.startsWith("/agenda/")) return "agenda";
  if (path.startsWith("/doulagem") || path === "/minhas-contracoes") return "doulagem";
  if (path === "/marketing" || path.startsWith("/marketing/")) return "marketing";
  if (path.startsWith("/solicitacoes")) return "requests";
  if (path.startsWith("/relatorios")) return "reports";
  return null;
}
