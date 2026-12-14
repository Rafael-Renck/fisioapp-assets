import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { PrintDocumentButton } from "../../../../components/print-document-button";
import { DocumentEndmark, DocumentLetterhead, DocumentProfessionalSignature } from "../../../../components/printable-document";
import { canAccessClinical, getSession } from "../../../../lib/platform";
import { readDb } from "../../../../lib/store";

const money = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
const dateLabel = (value: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${value}T12:00:00Z`));

export default async function FiscalDocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, requestHeaders = await headers(), request = new Request("http://localhost", { headers: requestHeaders }), session = await getSession(request);
  if (!session?.space || session.user.mustChangePassword || !canAccessClinical(session.user.role)) redirect("/login");
  const db = await readDb(session.space.id), document = db.fiscalDocuments.find(item => item.id === id && item.kind === "internal_receipt");
  if (!document) notFound();
  return <main className="clinical-report-page fiscal-print-page"><div className="clinical-report-toolbar"><Link href="/fiscal">← Voltar ao módulo fiscal</Link><PrintDocumentButton /></div><article className="clinical-report-document printable-document fiscal-receipt-document"><div className="fiscal-print-watermark">AMBIENTE DE TESTE · SEM VALIDADE FISCAL</div><DocumentLetterhead branding={db.profile} type="Comprovante de pagamento" title="Comprovante interno" subtitle={`Emitido em ${dateLabel(document.issueDate)}`} /><dl className="clinical-report-identification"><div><dt>Recebemos de</dt><dd>{document.patientName}</dd></div><div><dt>Identificação no sistema</dt><dd>{document.patientId}</dd></div>{document.patientTaxId && <div><dt>CPF informado</dt><dd>{document.patientTaxId}</dd></div>}<div><dt>Valor</dt><dd>{money(document.amountCents)}</dd></div></dl><section><h2>Referente a</h2><p>{document.description}</p></section><section className="fiscal-receipt-notice"><h2>Documento de demonstração</h2><p>Este comprovante foi criado no ambiente local de testes do FisioApp. Ele não substitui Receita Saúde, NFS-e ou qualquer documento fiscal exigido pela legislação.</p></section><footer><DocumentProfessionalSignature profile={db.profile} name={db.fiscalConfig.legalName || db.profile.displayName || "Profissional responsável"} registration={db.fiscalConfig.taxId || db.profile.registration || "Identificação não informada"} /></footer><DocumentEndmark label="Comprovante interno de teste" /></article></main>;
}
