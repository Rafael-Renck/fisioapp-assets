"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icon } from "../../components/icon";
import type { MarketingProfile } from "../../lib/store";

type Idea = { title: string; format: string; objective: string; hook: string; outline: string[]; caption: string; prompt: string };
type Message = { role: "user" | "assistant"; content: string };
const initialProfile: MarketingProfile = { specialties: "", audience: "", tone: "Acolhedor, claro e profissional", goals: "", differentiators: "", city: "" };

export default function MarketingPage() {
  const [profile, setProfile] = useState(initialProfile);
  const [professionalName, setProfessionalName] = useState("");
  const [summary, setSummary] = useState({ patients: 0, sessions: 0, records: 0 });
  const [useClinicalContext, setUseClinicalContext] = useState(true);
  const [topic, setTopic] = useState("");
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: "Olá, eu sou a Luma. Conte o que você deseja publicar ou qual público quer alcançar. Posso criar ideias, roteiros, legendas e prompts." }]);
  const [chatInput, setChatInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [chatting, setChatting] = useState(false);
  const [notice, setNotice] = useState("");
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => { fetch("/api/marketing", { cache: "no-store" }).then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error); setProfile({ ...initialProfile, ...result.profile }); setProfessionalName(result.professionalName || ""); setSummary(result.contextSummary || summary); }).catch(error => setNotice(error instanceof Error ? error.message : "Não foi possível carregar o Marketing.")).finally(() => setLoading(false)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, chatting]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setNotice("");
    try { const response = await fetch("/api/marketing", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setProfile(result.profile); setNotice("Perfil de marketing salvo. As próximas sugestões usarão esse posicionamento."); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível salvar o perfil."); }
  }
  async function generateIdeas() {
    setGenerating(true); setNotice("");
    try { const response = await fetch("/api/marketing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "ideas", topic, useClinicalContext }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setIdeas(result.ideas || []); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível gerar ideias."); }
    finally { setGenerating(false); }
  }
  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const message = chatInput.trim(); if (!message || chatting) return;
    const previous = messages, next = [...previous, { role: "user", content: message } as Message]; setMessages(next); setChatInput(""); setChatting(true); setNotice("");
    try { const response = await fetch("/api/marketing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "chat", message, history: previous.slice(1), useClinicalContext }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error); setMessages(current => [...current, { role: "assistant", content: result.answer }]); }
    catch (error) { setMessages(current => [...current, { role: "assistant", content: error instanceof Error ? error.message : "Não consegui responder agora." }]); }
    finally { setChatting(false); }
  }
  async function copy(text: string, label: string) { await navigator.clipboard.writeText(text); setNotice(`${label} copiado.`); }

  return <div className="marketing-page">
    <div className="page-heading marketing-heading"><div><p className="eyebrow">CONTEÚDO COM IDENTIDADE</p><h1>Marketing com a Luma</h1><p className="muted">Ideias que combinam com sua especialidade, seu público e sua forma de cuidar.</p></div><div className="marketing-context-badge"><Icon name="sparkles" size={18} /><span><strong>{professionalName || "Seu consultório"}</strong><small>{summary.sessions} atendimentos e {summary.records} registros ajudam a Luma a identificar temas</small></span></div></div>
    {notice && <div className="success-message" role="status"><span>{notice}</span><button className="icon-button" onClick={() => setNotice("")} aria-label="Fechar aviso"><Icon name="close" size={16} /></button></div>}
    <div className="marketing-layout">
      <aside className="panel marketing-profile"><div className="marketing-section-title"><span className="marketing-icon"><Icon name="patients" size={19} /></span><div><h2>Seu perfil de comunicação</h2><p>A Luma usa estas informações para escrever com a sua identidade.</p></div></div>
        {loading ? <p className="muted">Carregando perfil...</p> : <form onSubmit={saveProfile} className="marketing-profile-form">
          <label>Especialidades e serviços<textarea value={profile.specialties} onChange={event => setProfile({ ...profile, specialties: event.target.value })} rows={3} placeholder="Ex.: fisioterapia pélvica, obstetrícia e doulagem" /></label>
          <label>Público que você atende<textarea value={profile.audience} onChange={event => setProfile({ ...profile, audience: event.target.value })} rows={3} placeholder="Ex.: gestantes, puérperas e mulheres com dor pélvica" /></label>
          <label>Tom de voz<input value={profile.tone} onChange={event => setProfile({ ...profile, tone: event.target.value })} placeholder="Acolhedor, claro e profissional" /></label>
          <label>Objetivos do marketing<textarea value={profile.goals} onChange={event => setProfile({ ...profile, goals: event.target.value })} rows={2} placeholder="Ex.: educar, gerar confiança e atrair avaliações" /></label>
          <label>Seus diferenciais<textarea value={profile.differentiators} onChange={event => setProfile({ ...profile, differentiators: event.target.value })} rows={3} placeholder="O que torna seu atendimento especial?" /></label>
          <label>Cidade ou região<input value={profile.city} onChange={event => setProfile({ ...profile, city: event.target.value })} placeholder="Ex.: Recife e região metropolitana" /></label>
          <button className="primary" disabled={loading}><Icon name="check" size={17} /> Salvar meu perfil</button>
        </form>}
        <label className="marketing-context-toggle"><input type="checkbox" checked={useClinicalContext} onChange={event => setUseClinicalContext(event.target.checked)} /><span><strong>Usar temas dos atendimentos</strong><small>A Luma usa dados agregados e sem identificação de pacientes.</small></span></label>
      </aside>
      <main className="marketing-workspace">
        <section className="panel marketing-generator"><div className="marketing-section-title"><span className="marketing-icon coral"><Icon name="sparkles" size={19} /></span><div><h2>Ideias da Luma</h2><p>Receba uma ideia completa, pronta para adaptar e publicar.</p></div></div><div className="marketing-prompt-row"><textarea value={topic} onChange={event => setTopic(event.target.value)} rows={2} placeholder="Ex.: quero falar sobre dor lombar na gestação ou surpreenda-me com temas relevantes" /><button className="primary" type="button" onClick={generateIdeas} disabled={generating}>{generating ? "Luma está criando..." : <><Icon name="sparkles" size={17} /> Pedir ideias à Luma</>}</button></div>
          {ideas.length > 0 ? <div className="marketing-ideas">{ideas.map((idea, index) => <article className="marketing-idea-card" key={`${idea.title}-${index}`}><div className="marketing-idea-top"><span>{idea.format}</span><small>{idea.objective}</small></div><h3>{idea.title}</h3><blockquote>{idea.hook}</blockquote><ol>{idea.outline.map((line, lineIndex) => <li key={lineIndex}>{line}</li>)}</ol><details><summary>Ver legenda sugerida</summary><p>{idea.caption}</p><button type="button" onClick={() => copy(idea.caption, "Legenda")}>Copiar legenda</button></details><details><summary>Prompt para criar o conteúdo</summary><p>{idea.prompt}</p><button type="button" onClick={() => copy(idea.prompt, "Prompt")}>Copiar prompt</button></details></article>)}</div> : <div className="marketing-empty"><Icon name="sparkles" size={28} /><h3>Suas próximas ideias começam aqui</h3><p>Descreva um tema ou deixe a Luma combinar seu perfil com os assuntos mais presentes no consultório.</p></div>}
        </section>
        <section className="panel marketing-chat"><div className="marketing-section-title"><span className="marketing-icon violet"><Icon name="message" size={19} /></span><div><h2>Converse com a Luma</h2><p>Peça calendários, roteiros, legendas ou ajustes nas ideias.</p></div></div><div className="marketing-chat-messages" aria-live="polite">{messages.map((message, index) => <div className={`marketing-message ${message.role}`} key={index}><span>{message.role === "assistant" ? "Luma" : "Você"}</span><p>{message.content}</p>{message.role === "assistant" && index > 0 && <button type="button" onClick={() => copy(message.content, "Resposta")}>Copiar</button>}</div>)}{chatting && <div className="marketing-message assistant"><span>Luma</span><p className="marketing-typing">Pensando em uma resposta para você…</p></div>}<div ref={chatEnd} /></div><form className="marketing-chat-form" onSubmit={sendMessage}><textarea value={chatInput} onChange={event => setChatInput(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} rows={2} maxLength={2000} placeholder="Ex.: Luma, monte um calendário de 7 dias para falar com gestantes" /><button className="primary" disabled={chatting || !chatInput.trim()} aria-label="Enviar mensagem"><Icon name="arrow" size={18} /></button></form></section>
      </main>
    </div>
  </div>;
}
