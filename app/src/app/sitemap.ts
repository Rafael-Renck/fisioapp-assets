import type { MetadataRoute } from "next";
import { canUseSpace, readPlatform } from "../lib/platform";
import { readDb } from "../lib/store";

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [{ url: "https://fisioappsaude.com", changeFrequency: "weekly", priority: 1 }];
  const platform = await readPlatform();
  for (const space of platform.spaces) {
    if (!canUseSpace(space)) continue;
    const db = await readDb(space.id), page = db.publicProfile;
    if (page.enabled && page.allowIndexing && page.slug) entries.push({ url: `https://fisioappsaude.com/profissional/${page.slug}`, changeFrequency: "weekly", priority: .8 });
  }
  return entries;
}
