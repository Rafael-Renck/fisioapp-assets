import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: ["/", "/profissional/"], disallow: ["/api/", "/admin/", "/agenda", "/pacientes", "/prontuarios", "/configuracoes", "/relatorios", "/fiscal", "/marketing", "/suporte", "/solicitacoes", "/assinatura"] }, sitemap: "https://fisioappsaude.com/sitemap.xml", host: "https://fisioappsaude.com" };
}
