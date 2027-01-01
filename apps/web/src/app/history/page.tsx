"use client";

import { useEffect, useMemo, useState } from "react";
import {
  HISTORY_PAGE_SIZE,
  buildStockHistoryCsv,
  can,
  canAny,
  fetchStockHistoryForExport,
  fetchStockHistoryPage,
  findProductByBarcode,
  listWorkspaceUsers,
  searchProductsByPrefix,
  t,
  type Product,
  type StockHistory,
  type User,
} from "@himalaya/shared";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import { AccessDenied } from "@/components/AccessDenied";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";

function HistoryContent() {
  const { user, workspace } = useAuth();

  const [usersList, setUsersList] = useState<User[]>([]);
  const [filterUserId, setFilterUserId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [productQuery, setProductQuery] = useState("");
  const [productMatches, setProductMatches] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [cursorStack, setCursorStack] = useState<
    Array<QueryDocumentSnapshot<DocumentData> | null>
  >([null]);
  const [entries, setEntries] = useState<StockHistory[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [lastDoc, setLastDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canViewHistory = canAny(user, ["view_all_history", "view_own_history"]);
  const canViewAll = can(user, "view_all_history");
  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;

  useEffect(() => {
    if (!workspace || !canViewAll) return;
    let active = true;
    const clients = getWebFirebaseClients();
    listWorkspaceUsers(clients, workspace.id)
      .then((list) => {
        if (active) setUsersList(list);
      })
      .catch(() => {
        // Ignore non-fatal user list load failure
      });
    return () => {
      active = false;
    };
  }, [workspace, canViewAll]);

  useEffect(() => {
    if (!workspace || !user || !canViewHistory) return;
    let active = true;
    const clients = getWebFirebaseClients();

    fetchStockHistoryPage(clients, {
      workspaceId: workspace.id,
      currentUser: user,
      productId: selectedProduct?.id,
      filterUserId: filterUserId || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      pageSize: HISTORY_PAGE_SIZE,
      cursor: currentCursor,
    })
      .then((res) => {
        if (!active) return;
        setEntries(res.entries);
        setHasMore(res.hasMore);
        setLastDoc(res.lastDoc);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(mapAuthError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    workspace,
    user,
    canViewHistory,
    selectedProduct?.id,
    filterUserId,
    startDate,
    endDate,
    currentCursor,
  ]);

  const userDisplayMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (user) {
      map[user.id] = user.displayName;
    }
    for (const u of usersList) {
      map[u.id] = u.displayName;
    }
    return map;
  }, [usersList, user]);

  if (!user || !workspace) return null;
  if (!canViewHistory) return <AccessDenied />;

  async function handleProductSearch(text: string) {
    setProductQuery(text);
    const trimmed = text.trim();
    if (!trimmed || !workspace) {
      setProductMatches([]);
      return;
    }
    const clients = getWebFirebaseClients();
    try {
      const exact = await findProductByBarcode(clients, workspace.id, trimmed);
      if (exact) {
        setProductMatches([exact]);
        return;
      }
      const matches = await searchProductsByPrefix(
        clients,
        workspace.id,
        trimmed,
        10
      );
      setProductMatches(matches);
    } catch {
      setProductMatches([]);
    }
  }

  function handleSelectProduct(product: Product) {
    setLoading(true);
    setSelectedProduct(product);
    setProductQuery(product.name);
    setProductMatches([]);
    setCursorStack([null]);
  }

  function clearProductFilter() {
    setLoading(true);
    setSelectedProduct(null);
    setProductQuery("");
    setProductMatches([]);
    setCursorStack([null]);
  }

  async function handleExportCsv() {
    if (!workspace || !user) return;
    setExporting(true);
    setError(null);
    try {
      const clients = getWebFirebaseClients();
      const rows = await fetchStockHistoryForExport(clients, {
        workspaceId: workspace.id,
        currentUser: user,
        productId: selectedProduct?.id,
        filterUserId: filterUserId || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      const csv = buildStockHistoryCsv(rows, userDisplayMap);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `stock-history-${workspace.id}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setExporting(false);
    }
  }

  function typeLabel(type: StockHistory["type"]): string {
    switch (type) {
      case "add":
        return t("historyTypeAdd");
      case "remove":
        return t("historyTypeRemove");
      case "bill":
        return t("historyTypeBill");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t("historyTitle")}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            {canViewAll ? t("historySubtitle") : t("historyOwnOnlyNote")}
          </p>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExportCsv()}
          className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50"
        >
          {exporting ? t("exportingCsvButton") : t("exportCsvButton")}
        </button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      ) : null}

      <section className="grid gap-3 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <label
            htmlFor="histProdSearch"
            className="block text-xs font-medium text-zinc-700"
          >
            {t("filterProductLabel")}
          </label>
          <div className="mt-1 flex gap-1">
            <input
              id="histProdSearch"
              type="text"
              placeholder={t("filterProductPlaceholder")}
              value={productQuery}
              onChange={(e) => void handleProductSearch(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 px-3 py-1.5 text-sm focus:border-zinc-900 focus:outline-none"
            />
            {selectedProduct ? (
              <button
                type="button"
                onClick={clearProductFilter}
                className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs text-zinc-700 hover:bg-zinc-100"
              >
                {t("clearFilterButton")}
              </button>
            ) : null}
          </div>
          {productMatches.length > 0 && !selectedProduct ? (
            <div className="absolute z-20 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-zinc-200 bg-white shadow-lg">
              {productMatches.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectProduct(p)}
                  className="block w-full px-3 py-2 text-left text-xs hover:bg-zinc-100"
                >
                  <span className="font-medium text-zinc-900">{p.name}</span>{" "}
                  <span className="font-mono text-zinc-500">({p.barcode})</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {canViewAll ? (
          <div>
            <label
              htmlFor="histUser"
              className="block text-xs font-medium text-zinc-700"
            >
              {t("filterUserLabel")}
            </label>
            <select
              id="histUser"
              value={filterUserId}
              onChange={(e) => {
                setLoading(true);
                setFilterUserId(e.target.value);
                setCursorStack([null]);
              }}
              className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">{t("allUsersOption")}</option>
              {usersList.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayName} ({u.loginId})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="histStartDate"
            className="block text-xs font-medium text-zinc-700"
          >
            {t("filterStartDateLabel")}
          </label>
          <input
            id="histStartDate"
            type="date"
            value={startDate}
            onChange={(e) => {
              setLoading(true);
              setStartDate(e.target.value);
              setCursorStack([null]);
            }}
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-1.5 text-sm"
          />
        </div>

        <div>
          <label
            htmlFor="histEndDate"
            className="block text-xs font-medium text-zinc-700"
          >
            {t("filterEndDateLabel")}
          </label>
          <input
            id="histEndDate"
            type="date"
            value={endDate}
            onChange={(e) => {
              setLoading(true);
              setEndDate(e.target.value);
              setCursorStack([null]);
            }}
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-1.5 text-sm"
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white">
        {loading ? (
          <p className="p-5 text-base text-zinc-500">{t("loadingText")}</p>
        ) : entries.length === 0 ? (
          <p className="p-5 text-base text-zinc-500">{t("noHistoryFound")}</p>
        ) : (
          <>
            <div className="divide-y divide-zinc-100 md:hidden">
              {entries.map((entry) => {
                const sign = entry.type === "add" ? "+" : "-";
                return (
                  <div key={entry.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-base font-semibold text-zinc-900">
                        {entry.productName ?? entry.productId}
                      </p>
                      <span
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-sm font-semibold ${
                          entry.type === "add"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {typeLabel(entry.type)} {sign}
                        {entry.amount}
                      </span>
                    </div>
                    <p className="text-sm text-zinc-600">
                      {userDisplayMap[entry.userId] ?? entry.userId} •{" "}
                      {new Date(entry.createdAt).toLocaleString()}
                    </p>
                    <p className="font-mono text-sm text-zinc-700">
                      {entry.stockBefore} {"->"} {entry.stockAfter}
                      {entry.billId
                        ? ` • Bill: ${entry.billId}`
                        : entry.note
                          ? ` • ${entry.note}`
                          : ""}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-zinc-200 bg-zinc-50 text-zinc-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">{t("historyColTime")}</th>
                    <th className="px-4 py-3 font-medium">{t("historyColProduct")}</th>
                    <th className="px-4 py-3 font-medium">{t("historyColUser")}</th>
                    <th className="px-4 py-3 font-medium">{t("historyColType")}</th>
                    <th className="px-4 py-3 font-medium">{t("historyColChange")}</th>
                    <th className="px-4 py-3 font-medium">{t("historyColBeforeAfter")}</th>
                    <th className="px-4 py-3 font-medium">{t("historyColNote")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {entries.map((entry) => {
                    const sign = entry.type === "add" ? "+" : "-";
                    return (
                      <tr key={entry.id} className="hover:bg-zinc-50">
                        <td className="whitespace-nowrap px-4 py-3 text-zinc-600">
                          {new Date(entry.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 font-medium text-zinc-900">
                          {entry.productName ?? entry.productId}
                        </td>
                        <td className="px-4 py-3 text-zinc-700">
                          {userDisplayMap[entry.userId] ?? entry.userId}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded px-2 py-0.5 font-medium ${
                              entry.type === "add"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            {typeLabel(entry.type)}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono font-semibold text-zinc-900">
                          {sign}
                          {entry.amount}
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-700">
                          {entry.stockBefore} {"->"} {entry.stockAfter}
                        </td>
                        <td className="px-4 py-3 text-zinc-500">
                          {entry.billId ? `Bill: ${entry.billId}` : entry.note ?? "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 px-4 py-3 text-base text-zinc-600">
          <span>
            {t("pageLabel")} {cursorStack.length}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={cursorStack.length <= 1}
              onClick={() => {
                setLoading(true);
                setCursorStack((prev) => prev.slice(0, -1));
              }}
              className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
            >
              {t("previousPageButton")}
            </button>
            <button
              type="button"
              disabled={!hasMore || !lastDoc}
              onClick={() => {
                if (!lastDoc) return;
                setLoading(true);
                setCursorStack((prev) => [...prev, lastDoc]);
              }}
              className="min-h-[44px] rounded-xl border border-zinc-300 px-4 py-2 text-base font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40"
            >
              {t("nextPageButton")}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function HistoryPage() {
  return (
    <ProtectedLayout>
      <HistoryContent />
    </ProtectedLayout>
  );
}

