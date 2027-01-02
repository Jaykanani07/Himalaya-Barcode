import type { ModuleKey, Permission } from "./permissions";

/**
 * Timestamp stored as ISO-8601 string or epoch milliseconds in client models.
 */
export type TimestampValue = string | number;

export interface Workspace {
  id: string;
  name: string;
  prefix: string;
  ownerId: string;
  joinCode: string;
  qrVersion: number;
  allowNegativeStock: boolean;
  lastBackupAt?: TimestampValue;
  androidApkUrl?: string;
  address?: string;
  website?: string;
  /** Small image kept as a data URL: file storage needs a paid plan. */
  logo?: string;
  maxAdmins?: number;
  maxEmployees?: number;
  /** Missing means enabled. */
  enabled?: boolean;
  disabledModules?: ModuleKey[];
  createdAt: TimestampValue;
}

export interface User {
  id: string;
  workspaceId: string | null;
  displayName: string;
  loginId: string;
  roleId: string;
  roleName: string;
  permissions: Permission[];
  /** Missing on accounts saved before permissions were split up. */
  permsVersion?: number;
  seatRev?: number;
  active: boolean;
  createdAt: TimestampValue;
  updatedAt?: TimestampValue;
}

export type UserProfile = User;

export interface Role {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  permissions: Permission[];
  permsVersion?: number;
  isBuiltIn: boolean;
  createdAt: TimestampValue;
}

export interface Product {
  id: string;
  workspaceId: string;
  name: string;
  nameLower?: string;
  stock: number;
  unit: string;
  barcode: string;
  category?: string;
  lowStockLevel?: number;
  archived: boolean;
  lastHistoryId?: string;
  lastBillId?: string;
  createdAt: TimestampValue;
  updatedAt: TimestampValue;
}

/**
 * Stored separately at products/{productId}/private/pricing so roles without
 * view_price permission cannot read prices via Firestore Security Rules.
 */
export interface ProductPricing {
  workspaceId: string;
  price: number;
  updatedAt: TimestampValue;
}

export type StockChangeType = "add" | "remove" | "bill";

export interface StockHistory {
  id: string;
  workspaceId: string;
  productId: string;
  productName?: string;
  userId: string;
  type: StockChangeType;
  amount: number;
  stockBefore: number;
  stockAfter: number;
  billId?: string | null;
  note?: string;
  createdAt: TimestampValue;
}

export interface BillLine {
  productId: string;
  name: string;
  barcode?: string;
  price: number;
  quantity: number;
}

export interface Bill {
  id: string;
  workspaceId: string;
  billNumber: number;
  createdBy: string;
  createdAt: TimestampValue;
  customerName?: string | null;
  lines: BillLine[];
  /** productId to quantity sold; firestore.rules checks stock changes against it. */
  quantities?: Record<string, number>;
  /** Kept at 0 when tax is off so GST/tax can be enabled later without migration. */
  tax: number;
  total: number;
}

export interface WorkspaceCounter {
  workspaceId: string;
  nextBillNumber: number;
  nextBarcodeNumber: number;
}


/** seats/{workspaceId}: how many active admins and employees there are. */
export interface Seats {
  workspaceId: string;
  admins: number;
  employees: number;
  rev: number;
  lastUserId: string;
}
