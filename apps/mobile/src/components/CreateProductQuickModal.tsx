import { useState } from "react";
import { createProduct, t, type User, type Workspace } from "@himalaya/shared";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { mapMobileAuthError } from "../lib/authErrors";
import { getMobileFirebaseClients } from "../lib/firebase";

interface CreateProductQuickModalProps {
  visible: boolean;
  initialBarcode: string;
  user: User;
  workspace: Workspace;
  onClose: () => void;
  onCreated: () => void;
}

export function CreateProductQuickModal({
  visible,
  initialBarcode,
  user,
  workspace,
  onClose,
  onCreated,
}: CreateProductQuickModalProps) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("0");
  const [unit, setUnit] = useState("pcs");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setError(null);
    if (!name.trim()) {
      setError(t("errorMissingFields"));
      return;
    }
    const parsedPrice = Number(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError(t("errorInvalidProductPrice"));
      return;
    }

    setSaving(true);
    try {
      const clients = getMobileFirebaseClients();
      await createProduct(clients, {
        workspaceId: workspace.id,
        workspacePrefix: workspace.prefix,
        userId: user.id,
        name,
        price: parsedPrice,
        unit,
        barcode: initialBarcode,
        allowNegativeStock: workspace.allowNegativeStock,
      });
      setName("");
      setPrice("0");
      setUnit("pcs");
      onCreated();
      onClose();
    } catch (err) {
      setError(mapMobileAuthError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{t("createProductForBarcodeButton")}</Text>
          <Text style={styles.barcodeTag}>{initialBarcode}</Text>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Text style={styles.label}>{t("productNameLabel")}</Text>
          <TextInput
            style={styles.input}
            placeholder={t("productNamePlaceholder")}
            value={name}
            onChangeText={setName}
          />

          <View style={styles.row}>
            <View style={styles.half}>
              <Text style={styles.label}>{t("productPriceLabel")}</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                value={price}
                onChangeText={setPrice}
              />
            </View>
            <View style={styles.half}>
              <Text style={styles.label}>{t("productUnitLabel")}</Text>
              <TextInput
                style={styles.input}
                value={unit}
                onChangeText={setUnit}
              />
            </View>
          </View>

          <View style={styles.actions}>
            <Pressable style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>{t("cancelButton")}</Text>
            </Pressable>
            <Pressable
              style={[styles.saveBtn, saving && styles.disabled]}
              disabled={saving}
              onPress={() => void handleSave()}
            >
              <Text style={styles.saveText}>
                {saving
                  ? t("savingProductButton")
                  : t("createProductButton")}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 20,
  },
  sheet: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    padding: 18,
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: "#18181b",
  },
  barcodeTag: {
    alignSelf: "flex-start",
    backgroundColor: "#f4f4f5",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    fontSize: 12,
    fontWeight: "600",
    color: "#27272a",
  },
  error: {
    backgroundColor: "#fef2f2",
    color: "#b91c1c",
    padding: 8,
    borderRadius: 6,
    fontSize: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: "#3f3f46",
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    color: "#18181b",
  },
  row: {
    flexDirection: "row",
    gap: 10,
  },
  half: {
    flex: 1,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 10,
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: "#d4d4d8",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
  },
  cancelText: {
    fontSize: 13,
    color: "#27272a",
    fontWeight: "500",
  },
  saveBtn: {
    backgroundColor: "#18181b",
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
  },
  disabled: {
    opacity: 0.5,
  },
  saveText: {
    fontSize: 13,
    color: "#ffffff",
    fontWeight: "600",
  },
});

