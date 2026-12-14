"use client";

import { FormEvent, useState } from "react";

type Result = { code: string; description: string; source: string };

export function TussAnsSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function search(event: FormEvent) {
    event.preventDefault();
    if (query.trim().length < 2) return;
    setLoading(true);
    setMessage("");
    const response = await fetch("/api/faturamento/tuss/consulta?q=" + encodeURIComponent(query.trim()), { cache: "no-store" });
    const data = await response.json();
    setResults(data.results || []);
    if (!response.ok) setMessage(data.error || "Não foi possível consultar a ANS.");
    setLoading(false);
  }

  async function importProcedure(item: Result) {
    const response = await fetch("/api/faturamento/tuss", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codeType: "tuss", code: item.code, description: item.description, category: "Procedimentos em saúde" }) });
    const data = await response.json();
    setMessage(response.ok ? item.code + " importado para o catálogo." : data.error);
  }

  return <section className="billing-section"><div className="section-heading"><div><span className="eyebrow">FONTE OFICIAL ANS</span><h2>Consultar TUSS na ANS</h2><p className="billing-search-description">Pesquise na tabela TUSS 22 e importe procedimentos oficiais para o catálogo da clínica.</p></div></div><form className="tuss-search-form" onSubmit={search}><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Digite código ou descrição, ex.: fisioterapia" /><button className="primary" disabled={loading || query.trim().length < 2}>{loading ? "Consultando..." : "Consultar ANS"}</button></form>{message && <div className="success-message">{message}</div>}{results.length > 0 && <div className="tuss-search-results">{results.map(item => <article key={item.code}><div><strong>{item.code}</strong><span>{item.description}</span></div><button className="secondary" onClick={() => void importProcedure(item)}>Importar</button></article>)}</div>}</section>;
}
