import { getSession, noStore, readPlatform } from "../../../../lib/platform";
import { subscriptionContractClauses, subscriptionContractNumber } from "../../../../lib/subscription-contract";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const session = await getSession(request);
  if (!session) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 401 }));
  const requestedSpaceId = new URL(request.url).searchParams.get("spaceId") || "";
  const spaceId = session.user.role === "owner" ? requestedSpaceId : session.space?.id || "";
  if (!spaceId || session.user.role !== "owner" && spaceId !== session.space?.id) return noStore(Response.json({ error: "Acesso não autorizado." }, { status: 403 }));
  const platform = await readPlatform();
  const space = platform.spaces.find(item => item.id === spaceId);
  const agreement = space?.subscriptionRequest;
  if (!space || !agreement) return noStore(Response.json({ error: "Contrato ainda não foi aceito." }, { status: 404 }));
  return noStore(Response.json({
    spaceId: space.id, spaceName: space.name, status: space.subscriptionStatus,
    agreement: { ...agreement, contractNumber: agreement.contractNumber || subscriptionContractNumber(space.id, agreement.acceptedAt) },
    clauses: subscriptionContractClauses,
  }));
}
