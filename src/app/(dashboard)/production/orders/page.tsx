import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { ProductionOrdersClient } from "@/components/modules/production/ProductionOrdersClient";

export const dynamic = "force-dynamic";

export default async function ProductionOrdersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [orders, products] = await Promise.all([
    prisma.productionOrder.findMany({
      include: {
        product: true,
        createdBy: { select: { name: true } },
        materials: {
          include: { material: true },
        },
        productionLogs: true,
        qualityInspections: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.item.findMany({
      where: { type: "FINISHED_GOOD", isActive: true },
      include: {
        bomAsProduct: {
          include: { material: true },
        },
      },
      orderBy: { sku: "asc" },
    }),
  ]);

  const canCreate = ["ADMIN", "PPIC"].includes(user.role);

  return (
    <ProductionOrdersClient
      orders={orders}
      products={products}
      canCreate={canCreate}
    />
  );
}
