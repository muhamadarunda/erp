import { prisma } from "@/lib/db/prisma";
import { getSessionUser } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { ReportsClient } from "@/components/modules/reports/ReportsClient";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const [items, orders, logs, inspections, purchaseRequests] =
    await Promise.all([
      prisma.item.findMany({ orderBy: { sku: "asc" } }),
      prisma.productionOrder.findMany({
        include: {
          product: true,
          createdBy: true,
          productionLogs: true,
          qualityInspections: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.productionLog.findMany({
        include: {
          productionOrder: { include: { product: true } },
          loggedBy: true,
        },
        orderBy: { productionDate: "desc" },
      }),
      prisma.qualityInspection.findMany({
        include: {
          productionOrder: { include: { product: true } },
          inspectedBy: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.purchaseRequest.findMany({
        include: {
          supplier: true,
          productionOrder: true,
          requestedBy: true,
          items: { include: { item: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

  return (
    <ReportsClient
      items={items}
      orders={orders}
      logs={logs}
      inspections={inspections}
      purchaseRequests={purchaseRequests}
    />
  );
}
