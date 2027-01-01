import { useEffect, useMemo, useState } from "react";
import {
  HISTORY_PAGE_SIZE,
  can,
  fetchStockHistoryPage,
  findProductByBarcode,
  listWorkspaceUsers,
  searchProductsByPrefix,
  t,
  type Product,
  type StockHistory,
  type User,
  type Workspace,
} from "@himalaya/shared";
import type { DocumentData, QueryDocumentSnapshot } from "firebase/firestore";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { mapMobileAuthError } from "../lib/authErrors";
import { getMobileFirebaseClients } from "../lib/firebase";

interface HistoryScreenProps {
  user: User;
  workspace: Workspace;
}

function toLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function HistoryScreen({ user, workspace }: HistoryScreenProps) {
  const canViewAll = can(user, "view_all_history");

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
  const [reloadTick, setReloadTick] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;

  useEffect(() => {
    if (!canViewAll) return;
    let active = true;
    const clients = getMobileFirebaseClients();
    listWorkspaceUsers(clients, workspace.id)
      .then((list) => {
        if (active) setUsersList(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [workspace.id, canViewAll]);

  useEffect(() => {
    let active = true;
    const clients = getMobileFirebaseClients();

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
        if (active) setError(mapMobileAuthError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    workspace.id,
    user,
    selectedProduct?.id,
    filterUserId,
    startDate,
    endDate,
    currentCursor,
    reloadTick,
  ]);

  const userDisplayMap = useMemo(() => {
    const map: Record<string, string> = {
      [user.id]: user.displayName,
    };
    for (const u of usersList) {
      map[u.id] = u.displayName;
    }
    return map;
  }, [usersList, user]);

  async function handleProductSearch(text: string) {
    setProductQuery(text);
    const trimmed = text.trim();
    if (!trimmed) {
      setProductMatches([]);
      return;
    }
    const clients = getMobileFirebaseClients();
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
        8
      );
      setProductMatches(matches);
    } catch {
      setProductMatches([]);
    }
  }

  function applyDatePreset(preset: "all" | "today" | "week") {
    const now = new Date();
    setLoading(true);
    setCursorStack([null]);
    if (preset === "all") {
      setStartDate("");
      setEndDate("");
    } else if (preset === "today") {
      const today = toLocalYmd(now);
      setStartDate(today);
      setEndDate(today);
    } else {
      const start = new Date(now);
      start.setDate(now.getDate() - 6);
      setStartDate(toLocalYmd(start));
      setEndDate(toLocalYmd(now));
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
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.flexOne}>
          <Text style={styles.title}>{t("historyTitle")}</Text>
          {!canViewAll ? (
            <Text style={styles.subtitle}>{t("historyOwnOnlyNote")}</Text>
          ) : null}
        </View>
        <Pressable
          style={styles.refreshBtn}
          onPress={() => {
            setLoading(true);
            setReloadTick((n) => n + 1);
          }}
        >
          <Text style={styles.refreshBtnText}>{t("refreshButton")}</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.filterCard}>
        <Text style={styles.filterLabel}>{t("filterProductLabel")}</Text>
        <View style={styles.rowGap}>
          <TextInput
            style={[styles.input, styles.flexOne]}
            placeholder={t("filterProductPlaceholder")}
            value={productQuery}
            onChangeText={(val) => void handleProductSearch(val)}
          />
          {selectedProduct ? (
            <Pressable
              style={styles.clearBtn}
              onPress={() => {
                setLoading(true);
                setSelectedProduct(null);
                setProductQuery("");
                setProductMatches([]);
                setCursorStack([null]);
              }}
            >
              <Text style={styles.clearBtnText}>{t("clearFilterButton")}</Text>
            </Pressable>
          ) : null}
        </View>

        {productMatches.length > 0 && !selectedProduct ? (
          <View style={styles.matchList}>
            {productMatches.map((p) => (
              <Pressable
                key={p.id}
                style={styles.matchItem}
                onPress={() => {
                  setLoading(true);
                  setSelectedProduct(p);
                  setProductQuery(p.name);
                  setProductMatches([]);
                  setCursorStack([null]);
                }}
              >
                <Text style={styles.matchText}>
                  {p.name} ({p.barcode})
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {canViewAll && usersList.length > 0 ? (
          <>
            <Text style={styles.filterLabel}>{t("filterUserLabel")}</Text>
            <View style={styles.chipWrap}>
              <Pressable
                style={[styles.chip, !filterUserId && styles.chipActive]}
                onPress={() => {
                  setLoading(true);
                  setFilterUserId("");
                  setCursorStack([null]);
                }}
              >
                <Text
                  style={[
                    styles.chipText,
                    !filterUserId && styles.chipTextActive,
                  ]}
                >
                  {t("allUsersOption")}
                </Text>
              </Pressable>
              {usersList.map((u) => {
                const selected = filterUserId === u.id;
                return (
                  <Pressable
                    key={u.id}
                    style={[styles.chip, selected && styles.chipActive]}
                    onPress={() => {
                      setLoading(true);
                      setFilterUserId(u.id);
                      setCursorStack([null]);
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selected && styles.chipTextActive,
                      ]}
                    >
                      {u.displayName}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        <View style={styles.chipWrap}>
          <Pressable
            style={[styles.chip, !startDate && !endDate && styles.chipActive]}
            onPress={() => applyDatePreset("all")}
          >
            <Text
              style={[
                styles.chipText,
                !startDate && !endDate && styles.chipTextActive,
              ]}
            >
              {t("allDatesPresetButton")}
            </Text>
          </Pressable>
          <Pressable
            style={styles.chip}
            onPress={() => applyDatePreset("today")}
          >
            <Text style={styles.chipText}>{t("todayPresetButton")}</Text>
          </Pressable>
          <Pressable
            style={styles.chip}
            onPress={() => applyDatePreset("week")}
          >
            <Text style={styles.chipText}>{t("last7DaysPresetButton")}</Text>
          </Pressable>
        </View>
      </View>

      {loading ? (
        <View style={styles.emptyCard}>
          <Text style={styles.muted}>{t("loadingText")}</Text>
        </View>
      ) : entries.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.muted}>{t("noHistoryFound")}</Text>
        </View>
      ) : (
        <View style={styles.list}>
          {entries.map((entry) => {
            const sign = entry.type === "add" ? "+" : "-";
            return (
              <View key={entry.id} style={styles.entryCard}>
                <View style={styles.topRow}>
                  <Text style={styles.entryProduct}>
                    {entry.productName ?? entry.productId}
                  </Text>
                  <Text
                    style={[
                      styles.entryDelta,
                      entry.type === "add" ? styles.deltaAdd : styles.deltaRem,
                    ]}
                  >
                    {typeLabel(entry.type)} {sign}
                    {entry.amount}
                  </Text>
                </View>
                <Text style={styles.entryMeta}>
                  {userDisplayMap[entry.userId] ?? entry.userId} •{" "}
                  {entry.stockBefore} {"->"} {entry.stockAfter}
                </Text>
                <Text style={styles.entryDate}>
                  {new Date(entry.createdAt).toLocaleString()}
                  {entry.note ? ` • ${entry.note}` : ""}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      <View style={styles.pager}>
        <Text style={styles.muted}>
          {t("pageLabel")} {cursorStack.length}
        </Text>
        <View style={styles.rowGap}>
          <Pressable
            style={[
              styles.pageBtn,
              cursorStack.length <= 1 && styles.pageBtnDisabled,
            ]}
            disabled={cursorStack.length <= 1}
            onPress={() => {
              setLoading(true);
              setCursorStack((prev) => prev.slice(0, -1));
            }}
          >
            <Text style={styles.pageBtnText}>{t("previousPageButton")}</Text>
          </Pressable>
          <Pressable
            style={[
              styles.pageBtn,
              (!hasMore || !lastDoc) && styles.pageBtnDisabled,
            ]}
            disabled={!hasMore || !lastDoc}
            onPress={() => {
              if (!lastDoc) return;
              setLoading(true);
              setCursorStack((prev) => [...prev, lastDoc]);
            }}
          >
            <Text style={styles.pageBtnText}>{t("nextPageButton")}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
    paddingBottom: 24,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  flexOne: {
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181b",
  },
  subtitle: {
    fontSize: 12,
    color: "#52525b",
    marginTop: 2,
  },
  refreshBtn: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#18181b",
  },
  error: {
    backgroundColor: "#fef2f2",
    borderColor: "#fecaca",
    borderWidth: 1,
    color: "#b91c1c",
    padding: 10,
    borderRadius: 8,
    fontSize: 12,
  },
  filterCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e4e4e7",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#3f3f46",
  },
  rowGap: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  input: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 13,
    color: "#18181b",
  },
  clearBtn: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  clearBtnText: {
    fontSize: 12,
    color: "#27272a",
  },
  matchList: {
    borderWidth: 1,
    borderColor: "#e4e4e7",
    borderRadius: 8,
    backgroundColor: "#fafafa",
  },
  matchItem: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e4e4e7",
  },
  matchText: {
    fontSize: 12,
    color: "#18181b",
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "#ffffff",
  },
  chipActive: {
    backgroundColor: "#18181b",
    borderColor: "#18181b",
  },
  chipText: {
    fontSize: 12,
    color: "#3f3f46",
  },
  chipTextActive: {
    color: "#ffffff",
    fontWeight: "600",
  },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e4e4e7",
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  muted: {
    fontSize: 13,
    color: "#52525b",
  },
  list: {
    gap: 8,
  },
  entryCard: {
    backgroundColor: "#ffffff",
    borderColor: "#e4e4e7",
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  entryProduct: {
    fontSize: 14,
    fontWeight: "700",
    color: "#18181b",
    flex: 1,
  },
  entryDelta: {
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  deltaAdd: {
    backgroundColor: "#ecfdf5",
    color: "#065f46",
  },
  deltaRem: {
    backgroundColor: "#fef3c7",
    color: "#92400e",
  },
  entryMeta: {
    fontSize: 12,
    color: "#3f3f46",
  },
  entryDate: {
    fontSize: 11,
    color: "#71717a",
  },
  pager: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 4,
  },
  pageBtn: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pageBtnDisabled: {
    opacity: 0.4,
  },
  pageBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#18181b",
  },
});

