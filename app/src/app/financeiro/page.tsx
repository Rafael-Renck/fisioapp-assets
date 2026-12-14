"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Entry = { id: string; type: "receivable" | "payable"; description: string; category: string; costCenter?: string; amountCents: number; dueDate: string; status: string; recurrenceId?: string };
type Account = { id: string; name: string; type: string; currentBalanceCents: number };
type FinanceData = { entries: Entry[]; accounts: Account[]; summary: { receivable: number; payable: number; received: number; paid: number } };
type Modal = "entry" | "account" | null;

const money = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
const date = (value: string) => value ? new Intl.DateTimeFormat("pt-BR").format(new Date(`${value}T12:00:00`)) : "—";

export default function FinanceiroPage() {
  const [data, setData] = useState<FinanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<Modal>(null);
  const [entryType, setEntryType] = useState<"receivable" | "payable">("receivable");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const response = await fetch("/api/finance", { cache: "no-store" });
    if (response.ok) setData(await response.json());
    setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    const body = Object.fromEntries(new FormData(event.currentTarget).entries());
    const response = await fetch("/api/finance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) { setMessage(result.error || "Não foi possível salvar."); return; }
    event.currentTarget.reset(); setModal(null); await load();
  };

  const markPaid = async (id: string) => { await fetch("/api/finance", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action: "pay" }) }); await load(); };
  const entries = data?.entries || [];
  const active = entries.filter(item => item.status !== "canceled");
  const chart = useMemo(() => [34, 48, 42, 67, 56, 72, 61, 82, 70, 91, 76, 87], []);
  const totalBalance = (data?.accounts || []).reduce((sum, account) => sum + account.currentBalanceCents, 0);
  const pending = active.filter(item => item.status === "pending");
  const overdue = pending.filter(item => item.dueDate && item.dueDate < new Date().toISOString().slice(0, 10));
  const pendingReceivables = pending.filter(item => item.type === "receivable").reduce((sum, item) => sum + item.amountCents, 0);
  const pendingPayables = pending.filter(item => item.type === "payable").reduce((sum, item) => sum + item.amountCents, 0);

  return <main className="finance-modern">
    <header className="finance-modern-head">
      <div><p className="eyebrow">STUDIO DE PILATES · GESTÃO FINANCEIRA</p><h1>Financeiro do Studio</h1><p>Acompanhe mensalidades, despesas e o caixa do Pilates em um só lugar.</p></div>
      <div className="finance-period"><span>PERÍODO ATUAL</span><button type="button">Este mês ▾</button></div>
    </header>

    <nav className="finance-modern-nav" aria-label="Navegação financeira">
      <Link className="active" href="/financeiro">Visão geral</Link><button type="button" onClick={() => { setEntryType("receivable"); setModal("entry"); }}>Receitas</button><button type="button" onClick={() => { setEntryType("payable"); setModal("entry"); }}>Despesas</button><a href="#transactions">Transações</a><Link href="/fiscal">Fiscal</Link>
    </nav>

    <div className="finance-actions finance-page-actions"><button type="button" onClick={() => { setEntryType("receivable"); setModal("entry"); }}>＋ Receita</button><button className="danger" type="button" onClick={() => { setEntryType("payable"); setModal("entry"); }}>＋ Despesa</button><button type="button" onClick={() => setModal("account")}>＋ Conta ou caixa</button></div>

    <section className="finance-kpis">
      <article className="finance-kpi primary"><span>RECEITAS A RECEBER</span><strong>{money(data?.summary.receivable || 0)}</strong><small>Valores pendentes</small></article>
      <article className="finance-kpi"><span>DESPESAS A PAGAR</span><strong className="red">{money(data?.summary.payable || 0)}</strong><small>Compromissos em aberto</small></article>
      <article className="finance-kpi"><span>RECEBIDO</span><strong className="green">{money(data?.summary.received || 0)}</strong><small>Entradas confirmadas</small></article>
      <article className="finance-kpi"><span>PAGO</span><strong>{money(data?.summary.paid || 0)}</strong><small>Saídas confirmadas</small></article>
    </section>

    <section className="finance-modern-grid"><article className="finance-chart-card"><div className="finance-card-heading"><div><span>FLUXO DE CAIXA</span><h2>Entradas e saídas</h2></div><span>Últimos 30 dias</span></div><div className="finance-bars">{chart.map((height, index) => <i key={index} style={{ height: `${height}%` }} />)}</div><div className="finance-legend"><span><b />Receitas</span><span><b className="expense" />Despesas</span></div></article><article className="finance-cash-card"><div className="finance-card-heading"><div><span>POSIÇÃO FINANCEIRA</span><h2>Contas e caixas</h2></div><button type="button" onClick={() => setModal("account")}>＋</button></div><div className="finance-total-balance"><small>SALDO CONSOLIDADO</small><strong>{money(totalBalance)}</strong><span>Em todas as contas ativas</span></div>{(data?.accounts || []).length ? data!.accounts.map(account => <div className="finance-cash-row" key={account.id}><span>▣</span><div><strong>{account.name}</strong><small>{account.type === "cash" ? "Caixa" : account.type === "professional" ? "Profissional" : "Conta bancária"}</small></div><b>{money(account.currentBalanceCents)}</b></div>) : <p className="empty-state">Cadastre sua primeira conta ou caixa.</p>}</article></section>

    <section className="finance-insight-grid"><article className="finance-insight-card finance-insight-positive"><span className="finance-insight-icon">↗</span><div><small>PROJEÇÃO DO PERÍODO</small><strong>{money(totalBalance + pendingReceivables - pendingPayables)}</strong><p>Saldo atual + valores previstos</p></div></article><article className="finance-insight-card finance-insight-warning"><span className="finance-insight-icon">!</span><div><small>ATENÇÃO NECESSÁRIA</small><strong>{overdue.length} vencido{overdue.length === 1 ? "" : "s"}</strong><p>{overdue.length ? `${money(overdue.reduce((sum, item) => sum + item.amountCents, 0))} aguardando regularização` : "Nenhum lançamento vencido"}</p></div></article><article className="finance-breakdown"><div className="finance-card-heading"><div><span>COMPOSIÇÃO</span><h2>Valores em aberto</h2></div></div><div className="finance-breakdown-row"><span><i className="receivable-dot" />A receber</span><strong>{money(pendingReceivables)}</strong></div><div className="finance-breakdown-row"><span><i className="payable-dot" />A pagar</span><strong>{money(pendingPayables)}</strong></div><div className="finance-breakdown-track"><i style={{ width: `${Math.min(100, pendingReceivables + pendingPayables ? pendingReceivables / (pendingReceivables + pendingPayables) * 100 : 0)}%` }} /></div></article></section>

    <section className="finance-transactions" id="transactions"><div className="finance-card-heading"><div><span>ACOMPANHAMENTO</span><h2>Últimas transações</h2></div><span>{active.length} lançamentos</span></div><div className="finance-table"><div className="finance-table-head"><span>Descrição</span><span>Categoria</span><span>Vencimento</span><span>Tipo</span><span>Valor</span><span /></div>{loading ? <p className="empty-state">Carregando lançamentos…</p> : active.length ? active.slice(0, 12).map(item => <div className="finance-table-row" key={item.id}><span><b className={item.type}>{item.type === "receivable" ? "↑" : "↓"}</b>{item.description}</span><span>{item.category}</span><span>{date(item.dueDate)}</span><span className={`finance-pill ${item.status === "paid" ? "paid" : ""}`}>{item.status === "paid" ? "Pago" : item.type === "receivable" ? "A receber" : "A pagar"}</span><strong className={item.type}>{money(item.amountCents)}</strong><span>{item.status !== "paid" && <button type="button" onClick={() => void markPaid(item.id)}>Baixar</button>}</span></div>) : <p className="empty-state">Nenhuma transação cadastrada.</p>}</div></section>

    {modal && <div className="finance-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setModal(null); }}><section className="finance-modal" role="dialog" aria-modal="true" aria-labelledby="finance-modal-title"><div className="finance-modal-head"><div><span className="eyebrow">NOVO CADASTRO</span><h2 id="finance-modal-title">{modal === "account" ? "Adicionar conta ou caixa" : entryType === "receivable" ? "Adicionar receita" : "Adicionar despesa"}</h2><p>{modal === "account" ? "Organize onde o dinheiro da clínica está." : "Registre o lançamento com todos os detalhes."}</p></div><button type="button" className="finance-modal-close" onClick={() => setModal(null)} aria-label="Fechar">×</button></div>{message && <p className="finance-form-error">{message}</p>}{modal === "account" ? <form className="finance-modal-form" onSubmit={save}><input type="hidden" name="entity" value="account" /><label>Nome da conta ou caixa<input name="name" placeholder="Ex.: Banco principal" required /></label><label>Tipo<select name="accountType" defaultValue="bank"><option value="bank">Conta bancária</option><option value="cash">Caixa físico</option><option value="professional">Conta profissional</option></select></label><label>Saldo inicial<input name="openingBalance" type="number" step="0.01" min="0" placeholder="0,00" /></label><div className="finance-modal-footer"><button type="button" className="secondary" onClick={() => setModal(null)}>Cancelar</button><button className="primary" type="submit">Salvar conta</button></div></form> : <form className="finance-modal-form" onSubmit={save}><input type="hidden" name="type" value={entryType} /><div className="finance-modal-grid"><label>Tipo<select value={entryType} onChange={event => setEntryType(event.target.value as "receivable" | "payable")}><option value="receivable">Receita</option><option value="payable">Despesa</option></select></label><label>Descrição<input name="description" placeholder="Ex.: Consulta particular" required /></label><label>Valor<input name="amount" type="number" step="0.01" min="0.01" placeholder="0,00" required /></label><label>Vencimento<input name="dueDate" type="date" required /></label><label>Categoria<select name="category" defaultValue="Geral"><option>Geral</option><option>Atendimentos</option><option>Folha e profissionais</option><option>Impostos</option><option>Operacional</option><option>Marketing</option></select></label><label>Centro de custo<select name="costCenter" defaultValue=""><option value="">Não informado</option><option>Atendimento clínico</option><option>Administrativo</option><option>Marketing e vendas</option><option>Pessoas e profissionais</option><option>Estrutura e aluguel</option><option>Impostos e taxas</option></select></label><label>Recorrência<select name="recurrenceFrequency" defaultValue="none"><option value="none">Sem recorrência</option><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="yearly">Anual</option></select></label><label>Quantidade de ocorrências<input name="recurrenceCount" type="number" min="2" max="60" placeholder="Ex.: 12" /></label><label>Forma de pagamento<select name="paymentMethod" defaultValue=""><option value="">Não informado</option><option>Pix</option><option>Cartão</option><option>Dinheiro</option><option>Boleto</option><option>Transferência</option></select></label><label className="finance-modal-wide">Observações<textarea name="notes" rows={3} placeholder="Informações adicionais, centro de custo ou referência…" /></label></div><div className="finance-modal-footer"><button type="button" className="secondary" onClick={() => setModal(null)}>Cancelar</button><button className="primary" type="submit">Salvar lançamento</button></div></form>}</section></div>}
  </main>;
}
