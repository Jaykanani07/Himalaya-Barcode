import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import type { FirebaseClients } from "./firebase";
import { can } from "./permissions";
import type { StockHistory, User } from "./types";

export const HISTORY_PAGE_SIZE = 30;

export interface HistoryQueryOptions {
  workspaceId: string;
  currentUser: User;
  productId?: string;
  filterUserId?: string;
  /** Local YYYY-MM-DD start date (inclusive) */
  startDate?: string;
  /** Local YYYY-MM-DD end date (inclusive) */
  endDate?: string;
  pageSize?: number;
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
}

export interface HistoryPageResult {
  entries: StockHistory[];
  hasMore: boolean;
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
}

export function localDateStartIso(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0).toISOString();
}

export function localDateEndIso(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999).toISOString();
}

function buildHistoryConstraints(
  options: HistoryQueryOptions,
  effectiveLimit: number
): QueryConstraint[] {
  const constraints: QueryConstraint[] = [
    where("workspaceId", "==", options.workspaceId),
  ];

  if (options.productId) {
    constraints.push(where("productId", "==", options.productId));
  }

  // Employees without view_all_history must always filter to their own userId
  // so Firestore Security Rules permit the query.
  const canSeeAll = can(options.currentUser, "view_all_history");
  const targetUserId = canSeeAll
    ? options.filterUserId
    : options.currentUser.id;
  if (targetUserId) {
    constraints.push(where("userId", "==", targetUserId));
  }

  if (options.startDate) {
    constraints.push(where("createdAt", ">=", localDateStartIso(options.startDate)));
  }
  if (options.endDate) {
    constraints.push(where("createdAt", "<=", localDateEndIso(options.endDate)));
  }

  constraints.push(orderBy("createdAt", "desc"));

  if (options.cursor) {
    constraints.push(startAfter(options.cursor));
  }

  constraints.push(limit(effectiveLimit));
  return constraints;
}

export async function fetchStockHistoryPage(
  clients: FirebaseClients,
  options: HistoryQueryOptions
): Promise<HistoryPageResult> {
  const pageSize = options.pageSize ?? HISTORY_PAGE_SIZE;
  const constraints = buildHistoryConstraints(options, pageSize + 1);
  const q = query(collection(clients.db, "stockHistory"), ...constraints);
  const snap = await getDocs(q);

  const hasMore = snap.docs.length > pageSize;
  const visibleDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;

  return {
    entries: visibleDocs.map((d) => d.data() as StockHistory),
    hasMore,
    lastDoc: visibleDocs.length > 0 ? visibleDocs[visibleDocs.length - 1] : null,
  };
}

export async function fetchStockHistoryForExport(
  clients: FirebaseClients,
  options: Omit<HistoryQueryOptions, "cursor" | "pageSize">,
  maxRows = 1000
): Promise<StockHistory[]> {
  const constraints = buildHistoryConstraints(options, maxRows);
  const q = query(collection(clients.db, "stockHistory"), ...constraints);
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as StockHistory);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

/**
 * Formats StockHistory entries into RFC-4180 CSV suitable for Excel / Google Sheets.
 */
export function buildStockHistoryCsv(
  entries: readonly StockHistory[],
  userDisplayNames: Record<string, string> = {}
): string {
  const header = [
    "Timestamp",
    "Product",
    "ProductId",
    "User",
    "UserId",
    "Type",
    "Amount",
    "StockBefore",
    "StockAfter",
    "BillId",
    "Note",
  ].join(",");

  const rows = entries.map((entry) => {
    const userName = userDisplayNames[entry.userId] ?? entry.userId;
    return [
      escapeCsvCell(String(entry.createdAt)),
      escapeCsvCell(entry.productName ?? entry.productId),
      escapeCsvCell(entry.productId),
      escapeCsvCell(userName),
      escapeCsvCell(entry.userId),
      escapeCsvCell(entry.type),
      escapeCsvCell(entry.amount),
      escapeCsvCell(entry.stockBefore),
      escapeCsvCell(entry.stockAfter),
      escapeCsvCell(entry.billId ?? ""),
      escapeCsvCell(entry.note ?? ""),
    ].join(",");
  });

  return [header, ...rows].join("\r\n");
}

