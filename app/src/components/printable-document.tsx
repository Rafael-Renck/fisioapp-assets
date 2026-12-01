import Image from "next/image";
import type { CSSProperties } from "react";
import type { Profile } from "../lib/store";

export function DocumentLetterhead({ type, title, subtitle, branding }: { type: string; title: string; subtitle?: string; branding?: Pick<Profile, "documentLogo" | "documentAccent" | "displayName"> }) {
  const style = branding?.documentAccent ? { "--document-green": branding.documentAccent } as CSSProperties : undefined;
  return <div className="document-letterhead" style={style}><div className="document-letterhead-top"><div className="document-letterhead-brands">{branding?.documentLogo && <img className="document-custom-logo" src={branding.documentLogo} alt={branding.displayName || "Marca profissional"} />}<Image className={branding?.documentLogo ? "document-platform-logo" : ""} src="/logo.svg" alt="FisioApp" width={153} height={34} priority /></div><span>{type}</span></div><div className="document-letterhead-rule" /><p className="document-eyebrow">{branding?.documentLogo ? (branding.displayName || "DOCUMENTO PROFISSIONAL") : "CUIDADO QUE CONECTA"}</p><h1>{title}</h1>{subtitle && <p className="document-subtitle">{subtitle}</p>}</div>;
}

export function DocumentEndmark({ label }: { label: string }) {
  return <div className="document-endmark"><span>FisioApp · Cuidado que conecta</span><span>{label}</span></div>;
}
