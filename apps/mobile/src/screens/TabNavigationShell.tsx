import { useMemo, useState } from "react";
import {
  APP_NAME,
  can,
  canAny,
  isSuperAdminUser,
  t,
  type TranslationKey,
  type User,
  type Workspace,
} from "@himalaya/shared";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useOfflineStatus } from "../lib/useOfflineStatus";
import { BillingScreen } from "./BillingScreen";
import { HistoryScreen } from "./HistoryScreen";
import { ScanScreen } from "./ScanScreen";

export type MobileTabKey = "scan" | "history" | "billing" | "account";

export function getAllowedTabsForUser(user: User): MobileTabKey[] {
  const tabs: MobileTabKey[] = [];
  if (can(user, "scan_product")) {
    tabs.push("scan");
  }
  if (canAny(user, ["view_all_history", "view_own_history"])) {
    tabs.push("history");
  }
  if (can(user, "create_bill")) {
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
                    {t(`perm_${perm}` as TranslationKey)}
                  </Text>
                ))}
              </View>
            </View>

            {isSuperAdminUser(user) && onSwitchWorkspace ? (
              <Pressable
                style={styles.secondaryButton}
                onPress={onSwitchWorkspace}
              >
                <Text style={styles.secondaryButtonText}>
                  {t("switchWorkspaceButton")}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              style={styles.primaryButton}
              onPress={() => void onSignOut()}
            >
              <Text style={styles.primaryButtonText}>{t("signOutButton")}</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.tabBar}>
        {allowedTabs.map((tab) => {
          const active = tab === effectiveTab;
          return (
            <Pressable
              key={tab}
              style={[styles.tabItem, active && styles.tabItemActive]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {tabLabel(tab)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#fafafa",
  },
  header: {
    backgroundColor: "#ffffff",
    borderBottomColor: "#e4e4e7",
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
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
    color: "#18181b",
  },
  userSub: {
    fontSize: 14,
    color: "#52525b",
    marginTop: 2,
  },
  offlineBadge: {
    backgroundColor: "#fef3c7",
    color: "#92400e",
    paddingHorizontal: 10,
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
    gap: 14,
  },
  card: {
    backgroundColor: "#ffffff",
    borderColor: "#e4e4e7",
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 8,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181b",
  },
  cardBody: {
    fontSize: 16,
    color: "#52525b",
  },
  permWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  permPill: {
    backgroundColor: "#f4f4f5",
    color: "#27272a",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    fontSize: 14,
  },
  primaryButton: {
    minHeight: 48,
    backgroundColor: "#18181b",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "600",
  },
  secondaryButton: {
    minHeight: 48,
    borderColor: "#d4d4d8",
    borderWidth: 1,
    backgroundColor: "#ffffff",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryButtonText: {
    color: "#18181b",
    fontSize: 16,
    fontWeight: "600",
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#ffffff",
    borderTopColor: "#e4e4e7",
    borderTopWidth: 1,
  },
  tabItem: {
    flex: 1,
    minHeight: 52,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  tabItemActive: {
    borderTopColor: "#18181b",
    borderTopWidth: 3,
  },
  tabText: {
    fontSize: 15,
    color: "#71717a",
    fontWeight: "500",
  },
  tabTextActive: {
    color: "#18181b",
    fontWeight: "700",
  },
});
