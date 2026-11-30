"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { DocumentEndmark, DocumentLetterhead } from "../../../../components/printable-document";
import { PdfDocumentActions } from "../../../../components/pdf-document-actions";

type ContractData = {
  spaceId: string; spaceName: string; status: string; clauses: string[];
  agreement: { legalName: string; taxId: string; address: string; email: string; phone: string; plan: string; acceptedAt: string; acceptedIp: string; contractVersion: string; contractNumber: string };
};
const formatTaxId = (value: string) => value.length === 11 ? value.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : value.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");

export default function SubscriptionContractPage() {
  const { spaceId } = useParams<{ spaceId: string }>();
  const [data, setData] = useState<ContractData | null>(null), [message, setMessage] = useState("Carregando contrato…");
  useEffect(() => { fetch(`/api/subscription/contract?spaceId=${encodeURIComponent(spaceId)}`, { cache: "no-store" }).then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error); return result; }).then(setData).catch(error => setMessage(error instanceof Error ? error.message : "Não foi possível carregar o contrato.")); }, [spaceId]);
  if (!data) return <div className="subscription-document-page"><Link href="/assinatura">← Voltar</Link><p>{message}</p></div>;
  const { agreement } = data;
  const acceptedAt = new Date(agreement.acceptedAt);
  const filename = `contrato-fisioapp-${agreement.contractNumber.toLowerCase()}.pdf`;
  return <div className="subscription-document-page"><div className="clinical-report-toolbar"><Link href="/assinatura">← Voltar à assinatura</Link><PdfDocumentActions targetId="subscription-contract-document" filename={filename} /></div><article id="subscription-contract-document" className="clinical-report-document printable-document subscription-document"><DocumentLetterhead type="Contrato de licença de uso" title="Contrato de uso do FisioApp Saúde" subtitle={`Contrato nº ${agreement.contractNumber} · Versão ${agreement.contractVersion}`} /><section className="subscription-document-summary"><div><span>CONTRATANTE</span><strong>{agreement.legalName}</strong><small>{formatTaxId(agreement.taxId)}</small></div><div><span>CONSULTÓRIO</span><strong>{data.spaceName}</strong><small>Plano {agreement.plan}</small></div></section><section><h2>Identificação do contratante</h2><dl className="clinical-report-identification"><div><dt>Nome / razão social</dt><dd>{agreement.legalName}</dd></div><div><dt>CPF / CNPJ</dt><dd>{formatTaxId(agreement.taxId)}</dd></div><div><dt>E-mail</dt><dd>{agreement.email}</dd></div><div><dt>Telefone</dt><dd>{agreement.phone}</dd></div><div><dt>Endereço</dt><dd>{agreement.address}</dd></div><div><dt>Plano</dt><dd>{agreement.plan}</dd></div></dl></section><section><h2>Condições da licença</h2><ol className="subscription-document-clauses">{data.clauses.map((clause, index) => <li key={index}>{clause}</li>)}</ol><p>Este aceite formaliza a solicitação de assinatura. A ativação da licença ocorre após a confirmação comercial pelo administrador do FisioApp Saúde.</p></section><section className="subscription-acceptance-proof"><p className="document-eyebrow">COMPROVANTE DE ACEITE ELETRÔNICO</p><h2>Aceite registrado com sucesso</h2><dl><div><dt>Assinante</dt><dd>{agreement.legalName}</dd></div><div><dt>Data e horário</dt><dd>{acceptedAt.toLocaleString("pt-BR")}</dd></div><div><dt>Endereço IP</dt><dd>{agreement.acceptedIp}</dd></div><div><dt>Versão aceita</dt><dd>{agreement.contractVersion}</dd></div><div><dt>Identificador</dt><dd>{agreement.contractNumber}</dd></div></dl><p>A digitação do nome do contratante, acompanhada da confirmação expressa de leitura, foi registrada como assinatura eletrônica.</p></section><footer><div className="clinical-report-signature"><span /><strong>{agreement.legalName}</strong><small>Assinatura eletrônica registrada em {acceptedAt.toLocaleDateString("pt-BR")}</small></div></footer><DocumentEndmark label={`Contrato ${agreement.contractNumber}`} /></article></div>;
}
