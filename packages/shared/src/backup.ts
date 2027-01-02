import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  updateDoc,
  where,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import type { FirebaseClients } from "./firebase";
import { can } from "./permissions";
import { getProductPricing } from "./products";
import type {
  Bill,
  Product,
  Role,
  StockHistory,
  User,
  Workspace,
  WorkspaceCounter,
} from "./types";

export interface WorkspaceBackupPayload {
  exportedAt: string;
  workspace: Workspace;
  counters: WorkspaceCounter | null;
  roles: Role[];
  users: User[];
  products: Array<Product & { price?: number }>;
  stockHistory: StockHistory[];
  bills: Bill[];
}

async function fetchAllInPages<T>(
  clients: FirebaseClients,
  collectionName: string,
  workspaceId: string,
  orderField?: string
): Promise<T[]> {
  const results: T[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  const pageSize = 200;

  while (true) {
    const constraints: QueryConstraint[] = [
      where("workspaceId", "==", workspaceId),
    ];
    if (orderField) {
      // Descending matches the composite indexes in firestore.indexes.json.
      constraints.push(orderBy(orderField, "desc"));
    }
    if (cursor) {
      constraints.push(startAfter(cursor));
    }
    constraints.push(limit(pageSize));

    const snap = await getDocs(
      query(collection(clients.db, collectionName), ...constraints)
    );
    for (const d of snap.docs) {
      results.push(d.data() as T);
    }
    if (snap.docs.length < pageSize) break;
    cursor = snap.docs[snap.docs.length - 1];
  }

  return results;
}

/**
 * Exports all workspace data in paginated batches so a super admin can save
 * a regular manual JSON backup (Firestore Spark plan has no automatic backups).
 */
export async function exportWorkspaceBackupJson(
  clients: FirebaseClients,
  workspaceId: string,
  currentUser: User
): Promise<WorkspaceBackupPayload> {
  const exportedAt = new Date().toISOString();

  const [wsSnap, counterSnap, roles, users, products, stockHistory, bills] =
    await Promise.all([
      getDoc(doc(clients.db, "workspaces", workspaceId)),
      getDoc(doc(clients.db, "counters", workspaceId)),
      fetchAllInPages<Role>(clients, "roles", workspaceId),
      fetchAllInPages<User>(clients, "users", workspaceId),
      fetchAllInPages<Product>(clients, "products", workspaceId),
      fetchAllInPages<StockHistory>(
        clients,
        "stockHistory",
        workspaceId,
        "createdAt"
      ),
      fetchAllInPages<Bill>(clients, "bills", workspaceId, "createdAt"),
    ]);

  if (!wsSnap.exists()) {
    throw new Error("WORKSPACE_NOT_FOUND");
  }

  const canSeePrices = can(currentUser, "view_price");
  const productsWithPrices: Array<Product & { price?: number }> = [];
  for (const prod of products) {
    if (canSeePrices) {
      const pricing = await getProductPricing(clients, prod.id).catch(
        () => null
      );
      productsWithPrices.push({
        ...prod,
        ...(pricing ? { price: pricing.price } : {}),
      });
    } else {
      productsWithPrices.push(prod);
    }
  }

  await updateDoc(doc(clients.db, "workspaces", workspaceId), {
    lastBackupAt: exportedAt,
  });

  return {
    exportedAt,
    workspace: { ...(wsSnap.data() as Workspace), lastBackupAt: exportedAt },
    counters: counterSnap.exists()
      ? (counterSnap.data() as WorkspaceCounter)
      : null,
    roles,
    users,
    products: productsWithPrices,
    stockHistory,
    bills,
  };
}

export async function updateWorkspaceSettings(
  clients: FirebaseClients,
  workspaceId: string,
  patch: {
    allowNegativeStock?: boolean;
    androidApkUrl?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (typeof patch.allowNegativeStock === "boolean") {
    payload.allowNegativeStock = patch.allowNegativeStock;
  }
  if (typeof patch.androidApkUrl === "string") {
    payload.androidApkUrl = patch.androidApkUrl.trim();
  }
  if (Object.keys(payload).length === 0) return;
  await updateDoc(doc(clients.db, "workspaces", workspaceId), payload);
}

