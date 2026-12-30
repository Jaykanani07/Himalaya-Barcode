import { getSharedCheckMessage, t } from "@himalaya/shared";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{t("mobileWelcomeTitle")}</Text>
      <Text style={styles.subtitle}>{t("step2Ready")}</Text>
      <Text style={styles.badge}>{getSharedCheckMessage("mobile")}</Text>
      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: "600",
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: "#52525b",
    marginBottom: 12,
  },
  badge: {
    fontSize: 12,
    backgroundColor: "#f4f4f5",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
});
