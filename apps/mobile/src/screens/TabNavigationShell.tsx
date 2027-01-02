import { useMemo, useState } from "react";
import {
  APP_NAME,
  MODULES,
  MODULE_PERMISSIONS,
  can,
  canAny,
  isSuperAdminUser,
  t,
  type TranslationKey,
  type User,
  type Workspace,
} from "@himalaya/shared";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Tap } from "../components/ui";
import { useOfflineStatus } from "../lib/useOfflineStatus";
import { BillingScreen } from "./BillingScreen";
import { HistoryScreen } from "./HistoryScreen";
import { ScanScreen } from "./ScanScreen";

export type MobileTabKey = "scan" | "history" | "billing" | "account";
import { colors } from "../theme";

export function getAllowedTabsForUser(user: User): MobileTabKey[] {
  const tabs: MobileTabKey[] = [];
  if (can(user, "scan_product")) {
    tabs.push("scan");
  }
  if (canAny(user, ["view_all_history", "view_own_history"])) {
    tabs.push("history");
  }
  if (canAny(user, ["create_bill", "view_bills"]) && can(user, "view_price")) {
    tabs.push("billing");
  }
  tabs.push("account");
  return tabs;
}

interface TabNavigationShellProps {
  user: User;
  workspace: Workspace;
  onSignOut: () => Promise<void>;
  onSwitchWorkspace?: () => void;
}

export function TabNavigationShell({
  user,
  workspace,
  onSignOut,
  onSwitchWorkspace,
}: TabNavigationShellProps) {
  const allowedTabs = useMemo(() => getAllowedTabsForUser(user), [user]);
  const [activeTab, setActiveTab] = useState<MobileTabKey>(allowedTabs[0]);
  const [snapshotFromCache, setSnapshotFromCache] = useState(false);
  const isOffline = useOfflineStatus(snapshotFromCache);

  const effectiveTab = allowedTabs.includes(activeTab)
    ? activeTab
    : allowedTabs[0];

  // Scan sits in the middle of the bottom bar, as a raised button.
  const barTabs: MobileTabKey[] = allowedTabs.filter((tab) => tab !== "scan");
  if (allowedTabs.includes("scan")) {
    barTabs.splice(Math.floor(barTabs.length / 2), 0, "scan");
  }

  const tabLabel = (key: MobileTabKey): string => {
    switch (key) {
      case "scan":
        return t("tabScan");
      case "history":
        return t("tabHistory");
      case "billing":
        return t("tabBilling");
      case "account":
        return t("tabAccount");
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.shopName} numberOfLines={1}>
            {workspace.name}
          </Text>
          <Text style={styles.userSub} numberOfLines={1}>
            {user.displayName} • {user.roleName} • {APP_NAME}
          </Text>
        </View>
        {isOffline ? (
          <Text style={styles.offlineBadge}>{t("offlineBadge")}</Text>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {effectiveTab === "scan" ? (
          <ScanScreen
            user={user}
            workspace={workspace}
            isOffline={isOffline}
            onSnapshotCacheChange={setSnapshotFromCache}
          />
        ) : null}

        {effectiveTab === "history" ? (
          <HistoryScreen user={user} workspace={workspace} />
        ) : null}

        {effectiveTab === "billing" ? (
          <BillingScreen user={user} workspace={workspace} />
        ) : null}

        {effectiveTab === "account" ? (
          <View style={styles.accountStack}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{user.displayName}</Text>
              <Text style={styles.cardBody}>
                {t("userIdLabel")}: {user.loginId}
              </Text>
              <Text style={styles.cardBody}>
                {t("dashboardRoleLabel")}: {user.roleName}
              </Text>
              <Text style={styles.cardBody}>
                {t("dashboardWorkspaceLabel")}: {workspace.name}
              </Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {t("dashboardPermissionsTitle")}
              </Text>
              <View style={styles.permWrap}>
                {user.permissions.map((perm) => (
                  <Text key={perm} style={styles.permPill}>
                    {`${t(
                      `module_${MODULES.find((m) => MODULE_PERMISSIONS[m].includes(perm))}` as TranslationKey
                    )}: ${t(`perm_${perm}` as TranslationKey)}`}
                  </Text>
                ))}
              </View>
            </View>

            {isSuperAdminUser(user) && onSwitchWorkspace ? (
              <Tap
                style={styles.secondaryButton}
                onPress={onSwitchWorkspace}
              >
                <Text style={styles.secondaryButtonText}>
                  {t("switchWorkspaceButton")}
                </Text>
              </Tap>
            ) : null}

            <Tap
              style={styles.primaryButton}
              onPress={() => void onSignOut()}
            >
              <Text style={styles.primaryButtonText}>{t("signOutButton")}</Text>
            </Tap>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.tabBar}>
        {barTabs.map((tab) => {
          const active = tab === effectiveTab;
          return (
            <Tap
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={styles.tabItem}
              onPress={() => setActiveTab(tab)}
            >
              {tab === "scan" ? (
                <View style={styles.scanButton}>
                  <Text style={styles.scanButtonText}>{tabLabel(tab)}</Text>
                </View>
              ) : (
                <>
                  <View style={[styles.tabDot, active && styles.tabDotActive]} />
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {tabLabel(tab)}
                  </Text>
                </>
              )}
            </Tap>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.page,
  },
  header: {
    backgroundColor: colors.surface,
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  headerText: {
    flex: 1,
  },
  shopName: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.ink,
  },
  userSub: {
    fontSize: 14,
    color: colors.muted,
    marginTop: 0,
  },
  offlineBadge: {
    backgroundColor: "#fbeeeb",
    color: colors.warn,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    fontSize: 14,
    fontWeight: "700",
  },
  content: {
    padding: 16,
    flexGrow: 1,
  },
  accountStack: {
    gap: 16,
  },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.ink,
  },
  cardBody: {
    fontSize: 16,
    color: colors.muted,
  },
  permWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  permPill: {
    backgroundColor: colors.page,
    color: colors.ink,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: 8,
    fontSize: 14,
  },
  primaryButton: {
    minHeight: 48,
    backgroundColor: colors.accent,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryButton: {
    minHeight: 48,
    borderColor: colors.field,
    borderWidth: 1,
    backgroundColor: colors.surface,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "600",
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderTopColor: colors.line,
    borderTopWidth: 1,
  },
  tabItem: {
    flex: 1,
    minHeight: 60,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  tabDot: {
    width: 18,
    height: 3,
    borderRadius: 2,
    backgroundColor: "transparent",
  },
  tabDotActive: {
    backgroundColor: colors.accent,
  },
  tabText: {
    fontSize: 14,
    color: colors.muted,
    fontWeight: "500",
  },
  tabTextActive: {
    color: colors.accent,
    fontWeight: "700",
  },
  scanButton: {
    minWidth: 72,
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  scanButtonText: {
    color: colors.surface,
    fontSize: 15,
    fontWeight: "700",
  },
});
