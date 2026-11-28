import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { notFound, redirect } from "next/navigation";
import { ProductionOrderDetailClient } from "@/components/modules/production/ProductionOrderDetailClient";

export const dynamic = "force-dynamic";

export default async function ProductionOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const { id } = await params;

  const [order, suppliers] = await Promise.all([
    prisma.productionOrder.findUnique({
      where: { id },
      include: {
        product: true,
        createdBy: { select: { name: true } },
        materials: {
          include: { material: true },
          orderBy: { material: { sku: "asc" } },
        },
        purchaseRequests: {
          include: {
            supplier: true,
            items: { include: { item: true } },
          },
          orderBy: { createdAt: "desc" },
        },
        productionLogs: {
          include: { loggedBy: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
        },
        qualityInspections: {
          include: { inspectedBy: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
    }),
    prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { supplierCode: "asc" },
    }),
  ]);

  if (!order) {
    notFound();
  }

  return (
    <ProductionOrderDetailClient
      order={order}
      suppliers={suppliers}
      userRole={user.role}
    />
  );
}
