import { APP_NAME, t, type Workspace } from "@himalaya/shared";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

interface WorkspacePickerScreenProps {
  workspaces: Workspace[];
  loading: boolean;
  onSelect: (workspace: Workspace) => void;
  onRefresh: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function WorkspacePickerScreen({
  workspaces,
  loading,
  onSelect,
  onRefresh,
  onSignOut,
}: WorkspacePickerScreenProps) {
  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.flexOne}>
          <Text style={styles.brand}>{APP_NAME}</Text>
          <Text style={styles.title}>{t("selectWorkspaceMobileTitle")}</Text>
        </View>
        <Pressable
          style={styles.signOutBtn}
          onPress={() => void onSignOut()}
        >
          <Text style={styles.signOutText}>{t("signOutButton")}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {loading ? (
          <Text style={styles.muted}>{t("loadingText")}</Text>
        ) : workspaces.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.muted}>{t("selectWorkspaceMobileEmpty")}</Text>
          </View>
        ) : (
          workspaces.map((ws) => (
            <Pressable
              key={ws.id}
              style={styles.wsCard}
              onPress={() => onSelect(ws)}
            >
              <Text style={styles.wsName}>{ws.name}</Text>
              <Text style={styles.openText}>{t("openWorkspaceButton")}</Text>
            </Pressable>
          ))
        )}

        <Pressable
          style={styles.refreshBtn}
          onPress={() => void onRefresh()}
        >
          <Text style={styles.refreshText}>{t("refreshButton")}</Text>
        </Pressable>
      </ScrollView>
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
    borderBottomWidth: 1,
    borderBottomColor: "#e4e4e7",
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  flexOne: {
    flex: 1,
  },
  brand: {
    fontSize: 14,
    fontWeight: "600",
    color: "#71717a",
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#18181b",
    marginTop: 2,
  },
  signOutBtn: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
  },
  signOutText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#18181b",
  },
  list: {
    padding: 16,
    gap: 12,
  },
  emptyCard: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e4e4e7",
    padding: 20,
  },
  wsCard: {
    minHeight: 60,
    backgroundColor: "#ffffff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e4e4e7",
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  wsName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181b",
    flex: 1,
  },
  openText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#18181b",
  },
  refreshBtn: {
    marginTop: 8,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  refreshText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#3f3f46",
  },
  muted: {
    fontSize: 16,
    color: "#52525b",
  },
});

