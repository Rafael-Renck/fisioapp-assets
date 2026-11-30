export const SUBSCRIPTION_CONTRACT_VERSION = "2026-11-30.1";

export const subscriptionContractClauses = [
  "O FisioApp concede ao contratante uma licença de uso da plataforma enquanto a assinatura estiver ativa.",
  "O contratante é responsável pelos usuários autorizados e pela veracidade das informações inseridas.",
  "Os dados do consultório permanecem separados dos demais espaços e são tratados conforme a legislação aplicável.",
  "Valores, vencimento e forma de pagamento seguem a proposta comercial apresentada ao contratante.",
  "O cancelamento poderá ser solicitado ao suporte, respeitando obrigações e cobranças já vencidas.",
  "O aceite eletrônico registra data, horário, endereço IP e a versão deste documento.",
] as const;

export function subscriptionContractNumber(spaceId: string, acceptedAt: string) {
  return `FA-${acceptedAt.slice(0, 10).replaceAll("-", "")}-${spaceId.slice(0, 8).toUpperCase()}`;
}
