import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from "firebase/firestore";
import type { FirebaseClients } from "./firebase";
import { changeStock } from "./stock";
import type { Product, ProductPricing, WorkspaceCounter } from "./types";

export const PRODUCTS_PAGE_SIZE = 25;

export interface CreateProductParams {
  workspaceId: string;
  workspacePrefix: string;
  userId: string;
  name: string;
  /** Leave out when the creator may not set prices. */
  price?: number;
  unit: string;
  barcode?: string;
  category?: string;
  lowStockLevel?: number;
  initialStock?: number;
  allowNegativeStock?: boolean;
}

export interface UpdateProductParams {
  workspaceId: string;
  productId: string;
  name: string;
  /** Leave out to keep the saved price. */
  price?: number;
  unit: string;
  category?: string;
  lowStockLevel?: number;
  /** For someone who may change the price but not the details. */
  priceOnly?: boolean;
}

export interface ProductsPageResult {
  products: Product[];
  hasMore: boolean;
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  fromCache: boolean;
}

export function formatGeneratedBarcode(prefix: string, seq: number): string {
  return `${prefix}-${String(seq).padStart(6, "0")}`;
}

/** Number of products on sale; billed as one read per 1,000 products. */
export async function countProducts(
  clients: FirebaseClients,
  workspaceId: string
): Promise<number> {
  const q = query(
    collection(clients.db, "products"),
    where("workspaceId", "==", workspaceId),
    where("archived", "==", false)
  );
  return (await getCountFromServer(q)).data().count;
}

export async function findProductByBarcode(
  clients: FirebaseClients,
  workspaceId: string,
  barcode: string
): Promise<Product | null> {
  const cleanBarcode = barcode.trim();
  if (!cleanBarcode) return null;

  const q = query(
    collection(clients.db, "products"),
    where("workspaceId", "==", workspaceId),
    where("barcode", "==", cleanBarcode),
    limit(1)
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data() as Product;
}

export async function searchProductsByPrefix(
  clients: FirebaseClients,
  workspaceId: string,
  prefix: string,
  maxResults = 15
): Promise<Product[]> {
  const clean = prefix.trim().toLowerCase();
  if (!clean) return [];

  const q = query(
    collection(clients.db, "products"),
    where("workspaceId", "==", workspaceId),
    where("archived", "==", false),
    where("nameLower", ">=", clean),
    where("nameLower", "<=", `${clean}\uf8ff`),
    orderBy("nameLower"),
    limit(maxResults)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as Product);
}

/**
 * Looks up a single product by workspace + barcode and subscribes to live updates
 * for that single document only (1 Firestore read per scan).
 */
export function subscribeProductByBarcode(
  clients: FirebaseClients,
  workspaceId: string,
  barcode: string,
  onData: (result: { product: Product | null; fromCache: boolean; hasPendingWrites: boolean }) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const cleanBarcode = barcode.trim();
  const q = query(
    collection(clients.db, "products"),
    where("workspaceId", "==", workspaceId),
    where("barcode", "==", cleanBarcode),
    limit(1)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const first = snap.docs[0];
      onData({
        product: first ? (first.data() as Product) : null,
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    (err) => onError(err)
  );
}

/**
 * Creates a product and its private pricing document in one transaction.
 * Generates a unique Code 128 barcode value from counters/{workspaceId} unless a
 * custom non-duplicate barcode is supplied.
 */
export async function createProduct(
  clients: FirebaseClients,
  params: CreateProductParams
): Promise<{ product: Product; pricing: ProductPricing | null }> {
  const name = params.name.trim();
  const unit = params.unit.trim() || "pcs";
  const category = params.category?.trim();
  const customBarcode = params.barcode?.trim() ?? "";

  if (!name) {
    throw new Error("INVALID_PRODUCT_FIELDS");
  }
  if (
    params.price !== undefined &&
    (!Number.isFinite(params.price) || params.price < 0)
  ) {
    throw new Error("INVALID_PRODUCT_PRICE");
  }
  if (
    params.lowStockLevel !== undefined &&
    (!Number.isFinite(params.lowStockLevel) || params.lowStockLevel < 0)
  ) {
    throw new Error("INVALID_PRODUCT_FIELDS");
  }

  if (customBarcode) {
    const existing = await findProductByBarcode(
      clients,
      params.workspaceId,
      customBarcode
    );
    if (existing) {
      throw new Error("DUPLICATE_BARCODE");
    }
  } else {
    // Skip past any barcode string already claimed earlier by a custom barcode.
    const counterRefPre = doc(clients.db, "counters", params.workspaceId);
    for (let attempt = 0; attempt < 10; attempt++) {
      const counterSnap = await getDoc(counterRefPre);
      if (!counterSnap.exists()) break;
      const seq = (counterSnap.data() as WorkspaceCounter).nextBarcodeNumber;
      const candidate = formatGeneratedBarcode(params.workspacePrefix, seq);
      const clash = await findProductByBarcode(
        clients,
        params.workspaceId,
        candidate
      );
      if (!clash) break;
      await updateDoc(counterRefPre, { nextBarcodeNumber: seq + 1 });
    }
  }

  const productRef = doc(collection(clients.db, "products"));
  const pricingRef = doc(
    clients.db,
    "products",
    productRef.id,
    "private",
    "pricing"
  );
  const counterRef = doc(clients.db, "counters", params.workspaceId);

  const now = new Date().toISOString();

  const { product, pricing } = await runTransaction(clients.db, async (tx) => {
    let barcodeValue = customBarcode;

    if (!barcodeValue) {
      const counterSnap = await tx.get(counterRef);
      if (!counterSnap.exists()) {
        throw new Error("COUNTER_NOT_FOUND");
      }
      const counter = counterSnap.data() as WorkspaceCounter;
      const nextSeq = counter.nextBarcodeNumber;
      barcodeValue = formatGeneratedBarcode(params.workspacePrefix, nextSeq);
      tx.update(counterRef, {
        nextBarcodeNumber: nextSeq + 1,
      });
    }

    const newProduct: Product = {
      id: productRef.id,
      workspaceId: params.workspaceId,
      name,
      nameLower: name.toLowerCase(),
      stock: 0,
      unit,
      barcode: barcodeValue,
      ...(category ? { category } : {}),
      ...(params.lowStockLevel !== undefined
        ? { lowStockLevel: params.lowStockLevel }
        : {}),
      archived: false,
      createdAt: now,
      updatedAt: now,
    };

    const newPricing: ProductPricing | null =
      params.price === undefined
        ? null
        : { workspaceId: params.workspaceId, price: params.price, updatedAt: now };

    tx.set(productRef, newProduct);
    if (newPricing) tx.set(pricingRef, newPricing);

    return { product: newProduct, pricing: newPricing };
  });

  // If the admin provided opening stock, apply it via the single Stock function.
  const initialStock = params.initialStock ?? 0;
  if (initialStock > 0) {
    await changeStock(clients, {
      workspaceId: params.workspaceId,
      product,
      userId: params.userId,
      type: "add",
      amount: initialStock,
      allowNegativeStock: Boolean(params.allowNegativeStock),
      note: "Opening stock",
    });
    product.stock = initialStock;
  }

  return { product, pricing };
}

export async function updateProduct(
  clients: FirebaseClients,
  params: UpdateProductParams
): Promise<void> {
  const name = params.name.trim();
  const unit = params.unit.trim() || "pcs";
  const category = params.category?.trim();

  if (!name) {
    throw new Error("INVALID_PRODUCT_FIELDS");
  }
  if (
    params.price !== undefined &&
    (!Number.isFinite(params.price) || params.price < 0)
  ) {
    throw new Error("INVALID_PRODUCT_PRICE");
  }

  const now = new Date().toISOString();
  const batch = writeBatch(clients.db);

  if (!params.priceOnly) {
    batch.update(doc(clients.db, "products", params.productId), {
      name,
      nameLower: name.toLowerCase(),
      unit,
      category: category ?? "",
      ...(params.lowStockLevel !== undefined
        ? { lowStockLevel: params.lowStockLevel }
        : {}),
      updatedAt: now,
    });
  }

  if (params.price !== undefined) {
    batch.set(
      doc(clients.db, "products", params.productId, "private", "pricing"),
      {
        workspaceId: params.workspaceId,
        price: params.price,
        updatedAt: now,
      },
      { merge: true }
    );
  }

  await batch.commit();
}

export async function setProductArchived(
  clients: FirebaseClients,
  productId: string,
  archived: boolean
): Promise<void> {
  await updateDoc(doc(clients.db, "products", productId), {
    archived,
    updatedAt: new Date().toISOString(),
  });
}

export async function getProductPricing(
  clients: FirebaseClients,
  productId: string
): Promise<ProductPricing | null> {
  const snap = await getDoc(
    doc(clients.db, "products", productId, "private", "pricing")
  );
  return snap.exists() ? (snap.data() as ProductPricing) : null;
}

export async function fetchPricesForProducts(
  clients: FirebaseClients,
  productIds: readonly string[]
): Promise<Record<string, number>> {
  const entries = await Promise.all(
    productIds.map(async (id) => {
      try {
        const pricing = await getProductPricing(clients, id);
        return [id, pricing?.price] as const;
      } catch {
        return [id, undefined] as const;
      }
    })
  );

  const map: Record<string, number> = {};
  for (const [id, price] of entries) {
    if (typeof price === "number") {
      map[id] = price;
    }
  }
  return map;
}

/**
 * Listens ONLY to the current page of products (25 items) rather than the whole
 * catalog, keeping Firestore reads well within the Spark free tier.
 */
export function subscribeProductsPage(
  clients: FirebaseClients,
  options: {
    workspaceId: string;
    archived: boolean;
    searchPrefix?: string;
    pageSize?: number;
    cursor?: QueryDocumentSnapshot<DocumentData> | null;
  },
  onData: (result: ProductsPageResult) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const pageSize = options.pageSize ?? PRODUCTS_PAGE_SIZE;
  const prefix = (options.searchPrefix ?? "").trim().toLowerCase();

  const constraints: QueryConstraint[] = [
    where("workspaceId", "==", options.workspaceId),
    where("archived", "==", options.archived),
  ];

  if (prefix) {
    constraints.push(where("nameLower", ">=", prefix));
    constraints.push(where("nameLower", "<=", `${prefix}\uf8ff`));
  }

  constraints.push(orderBy("nameLower"));

  if (options.cursor) {
    constraints.push(startAfter(options.cursor));
  }

  constraints.push(limit(pageSize + 1));

  const q = query(collection(clients.db, "products"), ...constraints);
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const hasMore = snap.docs.length > pageSize;
      const visibleDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      onData({
        products: visibleDocs.map((d) => d.data() as Product),
        hasMore,
        lastDoc: visibleDocs.length > 0 ? visibleDocs[visibleDocs.length - 1] : null,
        fromCache: snap.metadata.fromCache,
      });
    },
    (err) => onError(err)
  );
}
