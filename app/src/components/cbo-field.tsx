"use client";

import { useEffect, useState } from "react";

type Result = { code: string; description: string };

export function CboField({ defaultValue = "" }: { defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue);
  const [results, setResults] = useState<Result[]>([]);
  useEffect(() => {
    const query = value.trim();
    if (query.length < 2) { setResults([]); return; }
    const timer = window.setTimeout(() => { fetch(`/api/faturamento/tuss/consulta?source=tuss-24&q=${encodeURIComponent(query)}`).then(response => response.ok ? response.json() : { results: [] }).then(data => setResults(Array.isArray(data.results) ? data.results.slice(0, 8) : [])).catch(() => setResults([])); }, 250);
    return () => window.clearTimeout(timer);
  }, [value]);
  return <><input name="cbo" value={value} onChange={event => setValue(event.target.value)} maxLength={6} inputMode="numeric" list="cbo-suggestions" placeholder="Digite código ou ocupação" /><datalist id="cbo-suggestions">{results.map(item => <option key={item.code} value={item.code}>{item.description}</option>)}</datalist>{results.length > 0 && <small className="users-field-hint">Sugestões ANS/CBO: {results.slice(0, 3).map(item => `${item.code} · ${item.description}`).join(" | ")}</small>}</>;
}
