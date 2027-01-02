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
import { StyleSheet, Text, TextInput, View } from "react-native";
import { mapMobileAuthError } from "../lib/authErrors";
import { getMobileFirebaseClients } from "../lib/firebase";
import { usePagedList } from "../lib/usePagedList";
import { ScrollList, SkeletonList, Tap } from "../components/ui";
import { colors } from "../theme";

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

  const [reloadTick, setReloadTick] = useState(0);
  const [error, setError] = useState<string | null>(null);


  const list = usePagedList<StockHistory>(
    [workspace.id, user.id, selectedProduct?.id, filterUserId, startDate, endDate, reloadTick].join("|"),
    async (cursor) => {
      const res = await fetchStockHistoryPage(getMobileFirebaseClients(), {
        workspaceId: workspace.id,
        currentUser: user,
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
    (err) => setError(mapMobileAuthError(err))
  );
  const entries = list.items;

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
        <Tap
          style={styles.refreshBtn}
          onPress={() => {
            setReloadTick((n) => n + 1);
          }}
        >
          <Text style={styles.refreshBtnText}>{t("refreshButton")}</Text>
        </Tap>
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
            <Tap
              style={styles.clearBtn}
              onPress={() => {
                setSelectedProduct(null);
                setProductQuery("");
                setProductMatches([]);
              }}
            >
              <Text style={styles.clearBtnText}>{t("clearFilterButton")}</Text>
            </Tap>
          ) : null}
        </View>

        {productMatches.length > 0 && !selectedProduct ? (
          <View style={styles.matchList}>
            {productMatches.map((p) => (
              <Tap
                key={p.id}
                style={styles.matchItem}
                onPress={() => {
                  setSelectedProduct(p);
                  setProductQuery(p.name);
                  setProductMatches([]);
                }}
              >
                <Text style={styles.matchText}>
                  {p.name} ({p.barcode})
                </Text>
              </Tap>
            ))}
          </View>
        ) : null}

        {canViewAll && usersList.length > 0 ? (
          <>
            <Text style={styles.filterLabel}>{t("filterUserLabel")}</Text>
            <View style={styles.chipWrap}>
              <Tap
                style={[styles.chip, !filterUserId && styles.chipActive]}
                onPress={() => {
                  setFilterUserId("");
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
              </Tap>
              {usersList.map((u) => {
                const selected = filterUserId === u.id;
                return (
                  <Tap
                    key={u.id}
                    style={[styles.chip, selected && styles.chipActive]}
                    onPress={() => {
                      setFilterUserId(u.id);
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
                  </Tap>
                );
              })}
            </View>
          </>
        ) : null}

        <View style={styles.chipWrap}>
          <Tap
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
          </Tap>
          <Tap
            style={styles.chip}
            onPress={() => applyDatePreset("today")}
          >
            <Text style={styles.chipText}>{t("todayPresetButton")}</Text>
          </Tap>
          <Tap
            style={styles.chip}
            onPress={() => applyDatePreset("week")}
          >
            <Text style={styles.chipText}>{t("last7DaysPresetButton")}</Text>
          </Tap>
        </View>
      </View>

      {list.loading ? (
        <SkeletonList />
      ) : entries.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.muted}>{t("noHistoryFound")}</Text>
        </View>
      ) : (
        <ScrollList
          hasMore={list.hasMore}
          loadingMore={list.loadingMore}
          onEndReached={list.loadMore}
        >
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
        </ScrollList>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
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
    color: colors.ink,
  },
  subtitle: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 0,
  },
  refreshBtn: {
    borderWidth: 1,
    borderColor: colors.field,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  refreshBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
  },
  error: {
    backgroundColor: "#fbeeeb",
    borderColor: colors.line,
    borderWidth: 1,
    color: colors.warn,
    padding: 8,
    borderRadius: 8,
    fontSize: 12,
  },
  filterCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
  },
  rowGap: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },
  input: {
    borderWidth: 1,
    borderColor: colors.field,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 13,
    color: colors.ink,
  },
  clearBtn: {
    borderWidth: 1,
    borderColor: colors.field,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  clearBtnText: {
    fontSize: 12,
    color: colors.ink,
  },
  matchList: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 8,
    backgroundColor: colors.page,
  },
  matchItem: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  matchText: {
    fontSize: 12,
    color: colors.ink,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.field,
    borderRadius: 16,
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  chipActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    fontSize: 12,
    color: colors.ink,
  },
  chipTextActive: {
    color: colors.surface,
    fontWeight: "600",
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  muted: {
    fontSize: 13,
    color: colors.muted,
  },
  list: {
    gap: 8,
  },
  entryCard: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 10,
    padding: 16,
    gap: 4,
  },
  entryProduct: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.ink,
    flex: 1,
  },
  entryDelta: {
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 0,
    borderRadius: 6,
  },
  deltaAdd: {
    backgroundColor: colors.accentSoft,
    color: colors.accent,
  },
  deltaRem: {
    backgroundColor: "#fbeeeb",
    color: colors.warn,
  },
  entryMeta: {
    fontSize: 12,
    color: colors.ink,
  },
  entryDate: {
    fontSize: 11,
    color: colors.muted,
  },
  pager: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 4,
  },
  pageBtn: {
    borderWidth: 1,
    borderColor: colors.field,
    backgroundColor: colors.surface,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  pageBtnDisabled: {
    opacity: 0.4,
  },
  pageBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
  },
});

