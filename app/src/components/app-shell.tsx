"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icon";
import { LogoutButton } from "./account-actions";
import { AiAssistant } from "./ai-assistant";
import { SuperadminSupportSwitcher } from "./superadmin-support-switcher";
import { moduleForPath, type ClinicModule } from "../lib/modules";

const navigation: { label: string; icon: IconName; href?: string; ownerOnly?: boolean }[] = [
  { label: "Início", icon: "home", href: "/" },
  { label: "Saúde dos consultórios", icon: "chart", href: "/admin/saude", ownerOnly: true },
  { label: "Pacientes", icon: "patients", href: "/pacientes" },
  { label: "Agenda", icon: "calendar", href: "/agenda" },
  { label: "Domiciliar", icon: "home", href: "/domiciliar" },
  { label: "Pilates", icon: "heart", href: "/pilates" },
  { label: "Gestão Pilates", icon: "patients", href: "/pilates/gestao" },
  { label: "Presença Pilates", icon: "calendar", href: "/pilates/presenca" },
  { label: "Evolução Pilates", icon: "notes", href: "/pilates/evolucao" },
  { label: "Doulagem", icon: "heart", href: "/doulagem" },
  { label: "Marketing", icon: "sparkles", href: "/marketing" },
  { label: "Solicitações", icon: "message", href: "/solicitacoes" },
  { label: "Financeiro", icon: "chart", href: "/financeiro" },
  { label: "Faturamento", icon: "receipt", href: "/faturamento" },
  { label: "Fiscal", icon: "receipt", href: "/fiscal" },
  { label: "Relatórios", icon: "chart", href: "/relatorios" },
  { label: "Suporte", icon: "help", href: "/suporte" },
  { label: "Configurações", icon: "notes", href: "/configuracoes" },
  { label: "Prontuários", icon: "notes", href: "/prontuarios" },
];
const fiscalEnabled = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ENABLE_FISCAL === "true";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const help = useRef<HTMLDialogElement>(null);
  const [spaceName, setSpaceName] = useState("Meu espaço");
  const [isOwner, setIsOwner] = useState(false);
  const [role, setRole] = useState("");
  const [spaceAccess, setSpaceAccess] = useState<{ mode: "subscription" | "demo"; expired: boolean; daysRemaining: number | null; demoEndsAt: string | null } | null>(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState("none");
  const [supportMode, setSupportMode] = useState(false);
  const [spaceModules, setSpaceModules] = useState<ClinicModule[]>([]);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => { fetch("/api/auth/me").then(response => response.ok ? response.json() : null).then(user => { if (user?.spaceName) setSpaceName(user.spaceName); if (user?.role === "owner") setIsOwner(true); if (user?.role) setRole(user.role); if (Array.isArray(user?.spaceModules)) setSpaceModules(user.spaceModules); if (user?.spaceAccess) setSpaceAccess(user.spaceAccess); if (user?.subscriptionStatus) setSubscriptionStatus(user.subscriptionStatus); setSupportMode(!!user?.supportMode); setMustChangePassword(!!user?.mustChangePassword); }).catch(() => undefined); }, []);
  useEffect(() => { const ping = () => fetch("/api/presence", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: pathname }), keepalive: true }).catch(() => undefined); ping(); const timer = window.setInterval(ping, 60_000); return () => window.clearInterval(timer); }, [pathname]);
  useEffect(() => { setMoreOpen(false); }, [pathname]);
  const isPilates = pathname.startsWith("/pilates");
  const visibleNavigation = navigation.filter(item => (!mustChangePassword || item.label === "Configurações" || item.label === "Início") && (!isPilates || item.label !== "Início") && (!item.ownerOnly || isOwner && !supportMode) && (fiscalEnabled || item.label !== "Fiscal") && (!item.href || !moduleForPath(item.href) || spaceModules.includes(moduleForPath(item.href)!)) && (role !== "reception" || !["Doulagem", "Marketing", "Solicitações", "Fiscal", "Relatórios", "Prontuários"].includes(item.label)));
  const mobilePrimary = visibleNavigation.slice(0, 4);
  const mobileMore = visibleNavigation.slice(4);
  if (["/login", "/setup", "/admin", "/minhas-contracoes"].includes(pathname) || pathname.startsWith("/convite/") || pathname.startsWith("/cadastro-paciente/") || pathname.startsWith("/profissional/")) return <>{children}</>;
  return <div className="app-frame">
    <a href="#conteudo" className="skip-link">Ir para o conteúdo</a>
    <aside className="sidebar">
      <Link href="/" className="brand" aria-label="FisioApp — início"><span className="brand-symbol"><Image src="/logo-mark.svg" alt="" width={41} height={41} /></span><span>fisio<span className="brand-light">app</span><small>CUIDADO QUE CONECTA</small></span></Link>
      <div className="workspace-label">{spaceName}</div>
      <nav className="desktop-nav" aria-label="Menu principal">{visibleNavigation.map(item => item.href ? <Link key={item.label} href={item.href} className={pathname === item.href || item.href === "/doulagem" && pathname.startsWith("/doulagem/") || item.href === "/prontuarios" && pathname.startsWith("/pacientes/") ? "selected" : ""} aria-current={pathname === item.href || item.href === "/doulagem" && pathname.startsWith("/doulagem/") || item.href === "/prontuarios" && pathname.startsWith("/pacientes/") ? "page" : undefined}><Icon name={item.icon} /><span>{item.label}</span></Link> : <button key={item.label} disabled><Icon name={item.icon} /><span>{item.label}</span><small>Em breve</small></button>)}</nav>
      <div className="sidebar-bottom"><div className="care-note"><Icon name="heart" /><strong>Mais tempo para cuidar.</strong><p>Uma rotina organizada começa com pequenos passos.</p></div><button className="help-button" onClick={() => help.current?.showModal()}><Icon name="help" /> Sobre esta versão</button><div className="profile"><span className="avatar">FA</span><div><strong>{spaceName}</strong><small>{isOwner ? "Super administrador" : role === "admin" ? "Administrador" : role === "reception" ? "Recepção" : role === "financial" ? "Financeiro" : "Profissional de saúde"}</small></div></div><LogoutButton className="sidebar-logout" /></div>
    </aside>
    <div className="app-body"><header className="app-topbar"><div className="desktop-breadcrumb">Consultório <span>/</span> <strong>{pathname === "/" ? "Visão geral" : pathname === "/admin/saude" ? "Saúde dos consultórios" : pathname === "/agenda" ? "Agenda" : pathname === "/domiciliar" ? "Atendimento domiciliar" : pathname.startsWith("/doulagem") ? "Doulagem" : pathname === "/marketing" ? "Marketing" : pathname === "/solicitacoes" ? "Solicitações" : pathname.startsWith("/fiscal") ? "Fiscal" : pathname.startsWith("/faturamento") ? "Faturamento" : pathname === "/relatorios" ? "Relatórios" : pathname === "/suporte" ? "Suporte" : pathname === "/assinatura" ? "Assinatura" : pathname === "/configuracoes/usuarios" ? "Usuários" : pathname.startsWith("/configuracoes/faturamento") ? "Configurações de faturamento" : pathname === "/configuracoes" ? "Configurações" : pathname === "/prontuarios" || pathname.startsWith("/pacientes/") ? "Prontuários" : "Pacientes"}</strong></div><Link href="/" className="mobile-brand"><Image src="/logo-mark.svg" alt="" width={29} height={29} /> fisioapp</Link><div className="topbar-right">{isOwner && <SuperadminSupportSwitcher supportMode={supportMode} currentSpace={spaceName} />}<span className="workspace-badge"><span /> {spaceName}</span><LogoutButton className="topbar-logout" /><span className="avatar" aria-label={spaceName}>FA</span></div></header>{supportMode && <div className="support-mode-banner"><strong>Modo suporte</strong><span>Visualizando {spaceName} em somente leitura</span><button onClick={() => fetch("/api/admin/support-context", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ spaceId: null }) }).then(() => { window.location.href = "/configuracoes"; })}>Sair do consultório</button></div>}{!isOwner && ["physio", "admin"].includes(role) && spaceAccess?.mode === "demo" && !spaceAccess.expired && <div className="demo-access-banner" role="status"><strong>Versão demo</strong><span>{spaceAccess.daysRemaining === 1 ? "1 dia restante" : `${spaceAccess.daysRemaining} dias restantes`}</span>{spaceAccess.demoEndsAt && <small>Acesso até {new Date(spaceAccess.demoEndsAt).toLocaleDateString("pt-BR")}</small>}<Link href="/assinatura">{subscriptionStatus === "payment_pending" ? "Acompanhar assinatura" : "Assinar agora"} →</Link></div>}<main id="conteudo" className="page-content">{children}</main><footer className="page-footer"><span>FisioApp · Feito para cuidar</span><button onClick={() => help.current?.showModal()}>Sobre esta versão <Icon name="help" size={15} /></button></footer></div>
    {moreOpen && mobileMore.length > 0 && <><button type="button" className="mobile-more-backdrop" aria-label="Fechar mais opções" onClick={() => setMoreOpen(false)} /><div id="mobile-more-menu" className="mobile-more-menu" onKeyDown={event => { if (event.key === "Escape") setMoreOpen(false); }}><strong>Mais opções</strong>{mobileMore.map(item => item.href && <Link key={item.label} href={item.href} onClick={() => setMoreOpen(false)}><Icon name={item.icon} size={19} />{item.label}</Link>)}</div></>}
    <nav className="bottom-nav" aria-label="Menu principal no celular">{mobilePrimary.map(item => item.href ? <Link href={item.href} key={item.label} className={pathname === item.href || item.href === "/doulagem" && pathname.startsWith("/doulagem/") || item.href === "/prontuarios" && pathname.startsWith("/pacientes/") ? "selected" : ""} aria-current={pathname === item.href || item.href === "/doulagem" && pathname.startsWith("/doulagem/") || item.href === "/prontuarios" && pathname.startsWith("/pacientes/") ? "page" : undefined}><Icon name={item.icon} /><span>{item.label}</span></Link> : null)}{mobileMore.length > 0 && <button type="button" className={moreOpen || mobileMore.some(item => item.href && (pathname === item.href || pathname.startsWith(`${item.href}/`))) ? "selected" : ""} aria-expanded={moreOpen} aria-controls="mobile-more-menu" onClick={() => setMoreOpen(open => !open)}><Icon name="menu" /><span>Mais</span></button>}</nav>
    <AiAssistant />
    <dialog className="info-dialog" ref={help} aria-labelledby="about-title" onClick={e => { if (e.target === e.currentTarget) help.current?.close(); }}><div className="modal-heading"><h2 id="about-title">Sobre o FisioApp Saúde</h2><button className="icon-button" aria-label="Fechar" onClick={() => help.current?.close()}><Icon name="close" /></button></div><p>Organize pacientes, agenda, prontuários, doulagem e pagamentos em um só lugar. As informações de cada consultório permanecem separadas e protegidas.</p><button className="primary" onClick={() => help.current?.close()}>Fechar</button></dialog>
  </div>;
}
