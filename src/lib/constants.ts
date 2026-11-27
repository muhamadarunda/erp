export const ROLES = [
  "ADMIN",
  "PPIC",
  "PURCHASING",
  "WAREHOUSE",
  "OPERATOR",
  "QC",
  "MANAGEMENT",
] as const;

export type UserRole = (typeof ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: "System Administrator",
  PPIC: "PPIC (Production Planning & Inventory Control)",
  PURCHASING: "Purchasing Officer",
  WAREHOUSE: "Warehouse & Logistics",
  OPERATOR: "Production Line Operator",
  QC: "Quality Control Inspector",
  MANAGEMENT: "Plant Management",
};

export const ITEM_TYPES = ["RAW_MATERIAL", "FINISHED_GOOD"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const ITEM_UNITS = ["KG", "PCS", "SET", "LITER", "METER", "BOX"] as const;

export const PR_STATUSES = [
  "DRAFT",
  "SUBMITTED",
  "APPROVED",
  "REJECTED",
  "PARTIALLY_RECEIVED",
  "RECEIVED",
  "CANCELLED",
] as const;
export type PRStatus = (typeof PR_STATUSES)[number];

export const PO_STATUSES = [
  "WAITING_MATERIAL",
  "READY",
  "IN_PROGRESS",
  "WAITING_QC",
  "COMPLETED",
  "CANCELLED",
] as const;
export type POStatus = (typeof PO_STATUSES)[number];

export const TRANSACTION_TYPES = [
  "OPENING",
  "RECEIPT",
  "ISSUE",
  "FINISHED_GOODS_RECEIPT",
  "ADJUSTMENT",
] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];
