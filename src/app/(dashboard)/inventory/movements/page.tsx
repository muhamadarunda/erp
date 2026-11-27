import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { MovementsClient } from "@/components/modules/inventory/MovementsClient";

export const dynamic = "force-dynamic";

export default async function InventoryMovementsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const movements = await prisma.inventoryTransaction.findMany({
    include: {
      item: true,
      createdBy: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return <MovementsClient movements={movements} />;
}
