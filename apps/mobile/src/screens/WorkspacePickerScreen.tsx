import { APP_NAME, t, type Workspace } from "@himalaya/shared";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Tap, SkeletonList } from "../components/ui";
import { colors } from "../theme";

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
        <Tap
          style={styles.signOutBtn}
          onPress={() => void onSignOut()}
        >
          <Text style={styles.signOutText}>{t("signOutButton")}</Text>
        </Tap>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {loading ? (
          <SkeletonList rows={2} />
        ) : workspaces.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.muted}>{t("selectWorkspaceMobileEmpty")}</Text>
          </View>
        ) : (
          workspaces.map((ws) => (
            <Tap
              key={ws.id}
              style={styles.wsCard}
              onPress={() => onSelect(ws)}
            >
              <Text style={styles.wsName}>{ws.name}</Text>
              <Text style={styles.openText}>{t("openWorkspaceButton")}</Text>
            </Tap>
          ))
        )}

        <Tap
          style={styles.refreshBtn}
          onPress={() => void onRefresh()}
        >
          <Text style={styles.refreshText}>{t("refreshButton")}</Text>
        </Tap>
      </ScrollView>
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
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  flexOne: {
    flex: 1,
  },
  brand: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.muted,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: colors.ink,
    marginTop: 0,
  },
  signOutBtn: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.field,
    backgroundColor: colors.surface,
  },
  signOutText: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.ink,
  },
  list: {
    padding: 16,
    gap: 16,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 24,
  },
  wsCard: {
    minHeight: 60,
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
  },
  wsName: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.ink,
    flex: 1,
  },
  openText: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.ink,
  },
  refreshBtn: {
    marginTop: 8,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.field,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  refreshText: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.ink,
  },
  muted: {
    fontSize: 16,
    color: colors.muted,
  },
});

