export type OperationType = "consultorio" | "clinica";
export type ModuleGroup = "operacao" | "gestao" | "especialidade";
export const CLINIC_MODULES = [
  { id: "patients", label: "Pacientes e prontuários", description: "Cadastros, histórico clínico e documentos", group: "operacao", availability: "both" },
  { id: "agenda", label: "Agenda", description: "Atendimentos, horários e confirmações", group: "operacao", availability: "both" },
  { id: "financial", label: "Financeiro", description: "Contas, recorrências, caixa e centros de custo", group: "gestao", availability: "both" },
  { id: "billing", label: "Faturamento TISS", description: "Guias, lotes, operadoras e XML", group: "gestao", availability: "both" },
  { id: "fiscal", label: "Fiscal", description: "Documentos fiscais e obrigações", group: "gestao", availability: "both" },
  { id: "reports", label: "Relatórios", description: "Indicadores operacionais e financeiros", group: "gestao", availability: "both" },
  { id: "home_care", label: "Atendimento domiciliar", description: "Visitas, deslocamentos e rotina fora do espaço", group: "especialidade", availability: "both" },
  { id: "pilates", label: "Studio de Pilates", description: "Alunos, aulas, planos e evolução", group: "especialidade", availability: "both" },
  { id: "doulagem", label: "Doulagem", description: "Contratos, pagamentos e acompanhamento", group: "especialidade", availability: "both" },
  { id: "marketing", label: "Marketing", description: "Conteúdo e sugestões com a Luma", group: "gestao", availability: "both" },
  { id: "requests", label: "Solicitações", description: "Pedidos de novos atendimentos", group: "operacao", availability: "both" },
] as const;
export type ClinicModule = typeof CLINIC_MODULES[number]["id"];
export const ALL_CLINIC_MODULES = CLINIC_MODULES.map(module => module.id) as ClinicModule[];
export const DEFAULT_CLINIC_MODULES: ClinicModule[] = CLINIC_MODULES.map(module => module.id);
export const DEFAULT_CONSULTORIO_MODULES: ClinicModule[] = ["patients", "agenda", "financial", "billing", "fiscal", "reports", "home_care", "marketing"];
export function defaultModulesForOperation(operationType: OperationType = "clinica"): ClinicModule[] { return operationType === "consultorio" ? [...DEFAULT_CONSULTORIO_MODULES] : [...DEFAULT_CLINIC_MODULES]; }
export function modulesForOperation(operationType: OperationType = "clinica") { return CLINIC_MODULES.filter(module => module.availability === "both" || module.availability === operationType); }
export function normalizeClinicModules(value: unknown, operationType: OperationType = "clinica"): ClinicModule[] {
  if (!Array.isArray(value)) return modulesForOperation(operationType).filter(module => defaultModulesForOperation(operationType).includes(module.id)).map(module => module.id);
  const selected = new Set(value.map(String));
  return modulesForOperation(operationType).filter(module => selected.has(module.id) || module.id === "home_care").map(module => module.id);
}
export function moduleForPath(path: string): ClinicModule | null {
  if (path === "/pacientes" || path.startsWith("/pacientes/") || path === "/prontuarios") return "patients";
  if (path === "/agenda" || path.startsWith("/agenda/")) return "agenda";
  if (path.startsWith("/doulagem") || path === "/minhas-contracoes") return "doulagem";
  if (path === "/marketing" || path.startsWith("/marketing/")) return "marketing";
  if (path.startsWith("/solicitacoes")) return "requests";
  if (path.startsWith("/relatorios")) return "reports";
  if (path.startsWith("/domiciliar")) return "home_care";
  if (path.startsWith("/pilates")) return "pilates";
  if (path.startsWith("/financeiro")) return "financial";
  if (path.startsWith("/faturamento")) return "billing";
  if (path.startsWith("/fiscal")) return "fiscal";
  return null;
}
