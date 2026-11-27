import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { StockOverviewClient } from "@/components/modules/inventory/StockOverviewClient";

export const dynamic = "force-dynamic";

export default async function StockOverviewPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const items = await prisma.item.findMany({
    where: { isActive: true },
    orderBy: [{ type: "desc" }, { sku: "asc" }],
  });

  const canAdjust = ["ADMIN", "WAREHOUSE"].includes(user.role);

  return <StockOverviewClient items={items} canAdjust={canAdjust} />;
}
