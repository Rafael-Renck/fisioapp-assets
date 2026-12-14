"use client";

import Link from "next/link";

const options = [
  ["Operadoras", "Cadastre operadoras, registro ANS, código do prestador e versão TISS.", "/configuracoes/faturamento/operadoras"],
  ["Cadastro TISS", "Configure os dados cadastrais do prestador usados nas guias.", "/faturamento/cadastro"],
  ["Contratos", "Defina regras, valores, planos e particularidades por operadora.", "/faturamento"],
  ["Procedimentos TUSS", "Mantenha códigos, descrições, CBO e valores negociados.", "/configuracoes/faturamento/tuss"],
  ["Assinatura e segurança", "Configure o canal de envio e os requisitos de assinatura quando aplicáveis.", "/faturamento/seguranca"],
];

export default function BillingSettingsPage() { return <main className="billing-page"><header className="billing-hero"><div><span className="eyebrow">CONFIGURAÇÕES</span><h1>Faturamento TISS</h1><p>Parametrize o faturamento antes de gerar guias e lotes.</p></div><Link className="secondary billing-back" href="/configuracoes">← Configurações</Link></header><section className="billing-section"><div className="section-heading"><div><span className="eyebrow">PARAMETRIZAÇÃO</span><h2>Configurações do faturamento</h2></div></div><div className="billing-settings-grid">{options.map(([title, description, href]) => <Link href={href} key={title}><span className="billing-settings-icon">✦</span><span><strong>{title}</strong><small>{description}</small></span><b>→</b></Link>)}</div></section><section className="billing-guidance"><strong>Área operacional</strong><span>O menu Faturamento continua disponível para criar guias, montar lotes, validar dados e baixar os XMLs.</span><Link className="secondary" href="/faturamento/guias">Abrir guias</Link></section></main>; }
