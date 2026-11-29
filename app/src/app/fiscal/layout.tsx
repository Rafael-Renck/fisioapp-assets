import { redirect } from "next/navigation";
import type { ReactNode } from "react";

export default function FiscalLayout({ children }: { children: ReactNode }) {
  const enabled = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ENABLE_FISCAL === "true";
  if (!enabled) redirect("/");
  return children;
}
