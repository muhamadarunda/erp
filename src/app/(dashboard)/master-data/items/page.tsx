import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { ItemsClient } from "@/components/modules/master-data/ItemsClient";

export const dynamic = "force-dynamic";

export default async function ItemsMasterPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const items = await prisma.item.findMany({
    include: {
      _count: {
        select: {
          inventoryTransactions: true,
          productionOrders: true,
          productionOrderMaterials: true,
          purchaseRequestItems: true,
        },
      },
    },
    orderBy: { sku: "asc" },
  });

  const canEdit = ["ADMIN", "PPIC", "WAREHOUSE"].includes(user.role);

  return <ItemsClient initialItems={items} canEdit={canEdit} />;
}
