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
import { AccessDenied } from "@/components/AccessDenied";
import { ProtectedLayout } from "@/components/ProtectedLayout";
import {
  Button,
  EmptyState,
  PageHeader,
  ScrollList,
  SkeletonList,
  inputClass,
} from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { mapAuthError } from "@/lib/authErrors";
import { getWebFirebaseClients } from "@/lib/firebase";
import { usePagedList } from "@/lib/usePagedList";

function HistoryContent() {
  const { user, workspace } = useAuth();

  const [usersList, setUsersList] = useState<User[]>([]);
  const [filterUserId, setFilterUserId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [productQuery, setProductQuery] = useState("");
  const [productMatches, setProductMatches] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canViewHistory = canAny(user, ["view_all_history", "view_own_history"]);
  const canViewAll = can(user, "view_all_history");

  const list = usePagedList<StockHistory>(
    workspace && user && canViewHistory
      ? [workspace.id, user.id, selectedProduct?.id, filterUserId, startDate, endDate].join("|")
      : null,
    async (cursor) => {
      const res = await fetchStockHistoryPage(getWebFirebaseClients(), {
        workspaceId: workspace!.id,
        currentUser: user!,
        productId: selectedProduct?.id,
        filterUserId: filterUserId || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        pageSize: HISTORY_PAGE_SIZE,
        cursor,
      });
      setError(null);
      return { items: res.entries, hasMore: res.hasMore, lastDoc: res.lastDoc };
    },
    (err) => setError(mapAuthError(err))
  );
  const entries = list.items;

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
    setSelectedProduct(product);
    setProductQuery(product.name);
    setProductMatches([]);
  }

  function clearProductFilter() {
    setSelectedProduct(null);
    setProductQuery("");
    setProductMatches([]);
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
      <PageHeader
        title={t("historyTitle")}
        subtitle={canViewAll ? t("historySubtitle") : t("historyOwnOnlyNote")}
        action={
          <Button variant="secondary" busy={exporting} onClick={() => void handleExportCsv()}>
            {exporting ? t("exportingCsvButton") : t("exportCsvButton")}
          </Button>
        }
      />

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-line bg-warn-soft px-4 py-2 text-sm text-warn"
        >
          {error}
        </div>
      ) : null}

      <section className="grid gap-4 rounded-xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <label
            htmlFor="histProdSearch"
            className="block text-xs font-medium text-ink"
          >
            {t("filterProductLabel")}
          </label>
          <div className="mt-2 flex gap-2">
            <input
              id="histProdSearch"
              type="text"
              placeholder={t("filterProductPlaceholder")}
              value={productQuery}
              onChange={(e) => void handleProductSearch(e.target.value)}
              className={inputClass}
            />
            {selectedProduct ? (
              <button
                type="button"
                onClick={clearProductFilter}
                className="rounded-xl border border-field px-2 py-2 text-xs text-ink hover:bg-accent-soft"
              >
                {t("clearFilterButton")}
              </button>
            ) : null}
          </div>
          {productMatches.length > 0 && !selectedProduct ? (
            <div className="absolute z-20 mt-2 max-h-48 w-full overflow-auto rounded-xl border border-line bg-surface shadow-lg">
              {productMatches.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectProduct(p)}
                  className="block w-full px-4 py-2 text-left text-xs hover:bg-accent-soft"
                >
                  <span className="font-medium text-ink">{p.name}</span>{" "}
                  <span className="font-mono text-muted">({p.barcode})</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {canViewAll ? (
          <div>
            <label
              htmlFor="histUser"
              className="block text-xs font-medium text-ink"
            >
              {t("filterUserLabel")}
            </label>
            <select
              id="histUser"
              value={filterUserId}
              onChange={(e) => {
                setFilterUserId(e.target.value);
                          }}
              className={inputClass}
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
            className="block text-xs font-medium text-ink"
          >
            {t("filterStartDateLabel")}
          </label>
          <input
            id="histStartDate"
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
                      }}
            className={inputClass}
          />
        </div>

        <div>
          <label
            htmlFor="histEndDate"
            className="block text-xs font-medium text-ink"
          >
            {t("filterEndDateLabel")}
          </label>
          <input
            id="histEndDate"
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
                      }}
            className={inputClass}
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        {list.loading ? (
          <SkeletonList className="px-4" />
        ) : entries.length === 0 ? (
          <EmptyState text={t("noHistoryFound")} />
        ) : (
          <ScrollList
            hasMore={list.hasMore}
            loadingMore={list.loadingMore}
            onEndReached={list.loadMore}
          >
            <div className="divide-y divide-line md:hidden">
              {entries.map((entry) => {
                const sign = entry.type === "add" ? "+" : "-";
                return (
                  <div key={entry.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-heading">
                        {entry.productName ?? entry.productId}
                      </p>
                      <span
                        className={`shrink-0 rounded-xl px-2 py-1 text-sm font-semibold ${
                          entry.type === "add"
                            ? "bg-accent-soft text-accent"
                            : "bg-warn-soft text-warn"
                        }`}
                      >
                        {typeLabel(entry.type)} {sign}
                        {entry.amount}
                      </span>
                    </div>
                    <p className="text-sm text-muted">
                      {userDisplayMap[entry.userId] ?? entry.userId} •{" "}
                      {new Date(entry.createdAt).toLocaleString()}
                    </p>
                    <p className="font-mono text-sm text-ink">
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
                <thead className="sticky top-0 border-b border-line bg-page text-muted">
                  <tr>
                    <th className="px-4 py-4 font-medium">{t("historyColTime")}</th>
                    <th className="px-4 py-4 font-medium">{t("historyColProduct")}</th>
                    <th className="px-4 py-4 font-medium">{t("historyColUser")}</th>
                    <th className="px-4 py-4 font-medium">{t("historyColType")}</th>
                    <th className="px-4 py-4 font-medium">{t("historyColChange")}</th>
                    <th className="px-4 py-4 font-medium">{t("historyColBeforeAfter")}</th>
                    <th className="px-4 py-4 font-medium">{t("historyColNote")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {entries.map((entry) => {
                    const sign = entry.type === "add" ? "+" : "-";
                    return (
                      <tr key={entry.id} className="hover:bg-accent-soft">
                        <td className="whitespace-nowrap px-4 py-4 text-muted">
                          {new Date(entry.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-4 font-medium text-ink">
                          {entry.productName ?? entry.productId}
                        </td>
                        <td className="px-4 py-4 text-ink">
                          {userDisplayMap[entry.userId] ?? entry.userId}
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`rounded px-2 py-0 font-medium ${
                              entry.type === "add"
                                ? "bg-accent-soft text-accent"
                                : "bg-warn-soft text-warn"
                            }`}
                          >
                            {typeLabel(entry.type)}
                          </span>
                        </td>
                        <td className="px-4 py-4 font-mono font-semibold text-ink">
                          {sign}
                          {entry.amount}
                        </td>
                        <td className="px-4 py-4 font-mono text-ink">
                          {entry.stockBefore} {"->"} {entry.stockAfter}
                        </td>
                        <td className="px-4 py-4 text-muted">
                          {entry.billId ? `Bill: ${entry.billId}` : entry.note ?? "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ScrollList>
        )}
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

