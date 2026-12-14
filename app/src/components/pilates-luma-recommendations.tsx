"use client";
import { useEffect, useState } from "react";
import { Icon } from "./icon";
export function PilatesLumaRecommendations() {
  const [summary, setSummary] = useState<{ activeStudents: number; attendanceRate: number; absences: number; makeups: number } | null>(null);
  useEffect(() => { fetch("/api/pilates", { cache: "no-store" }).then(response => response.ok ? response.json() : null).then(data => setSummary(data?.summary || null)).catch(() => undefined); }, []);
  if (!summary) return null;
  const suggestions = summary.absences > 0 ? [`Há ${summary.absences} falta(s) para revisar e oferecer reposição.`] : ["A frequência está em dia. Considere enviar uma mensagem de acompanhamento aos alunos."];
  if (summary.attendanceRate < 75) suggestions.push("A taxa de presença está abaixo de 75%; avalie lembretes antes das aulas.");
  if (summary.makeups > 0) suggestions.push(`${summary.makeups} reposição(ões) registrada(s): confira os horários disponíveis na grade.`);
  return <section className="panel pilates-luma-card"><div className="pilates-luma-title"><span>✦</span><div><p className="eyebrow">LUMA RECOMENDA</p><h2>Próximas ações do Studio</h2></div><button type="button" className="secondary" onClick={() => window.dispatchEvent(new Event("fisioapp:open-luma"))}><Icon name="sparkles" size={15} /> Conversar</button></div><div className="pilates-luma-suggestions">{suggestions.slice(0, 3).map(item => <p key={item}>{item}</p>)}</div></section>;
}
