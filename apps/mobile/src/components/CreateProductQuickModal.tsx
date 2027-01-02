import { useState } from "react";
import { can, createProduct, t, type User, type Workspace } from "@himalaya/shared";
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Tap } from "./ui";
import { mapMobileAuthError } from "../lib/authErrors";
import { getMobileFirebaseClients } from "../lib/firebase";
import { colors } from "../theme";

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

  const canEditPrice = can(user, "edit_price");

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
        price: canEditPrice ? parsedPrice : undefined,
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
            {canEditPrice ? (
            <View style={styles.half}>
              <Text style={styles.label}>{t("productPriceLabel")}</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                value={price}
                onChangeText={setPrice}
              />
            </View>
            ) : null}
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
            <Tap style={styles.cancelBtn} onPress={onClose}>
              <Text style={styles.cancelText}>{t("cancelButton")}</Text>
            </Tap>
            <Tap
              style={[styles.saveBtn, saving && styles.disabled]}
              disabled={saving}
              onPress={() => void handleSave()}
            >
              <Text style={styles.saveText}>
                {saving
                  ? t("savingProductButton")
                  : t("createProductButton")}
              </Text>
            </Tap>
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
    padding: 24,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 16,
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: colors.ink,
  },
  barcodeTag: {
    alignSelf: "flex-start",
    backgroundColor: colors.page,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
  },
  error: {
    backgroundColor: "#fbeeeb",
    color: colors.warn,
    padding: 8,
    borderRadius: 6,
    fontSize: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.ink,
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.field,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 14,
    color: colors.ink,
  },
  row: {
    flexDirection: "row",
    gap: 8,
  },
  half: {
    flex: 1,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 8,
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: colors.field,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
  },
  cancelText: {
    fontSize: 13,
    color: colors.ink,
    fontWeight: "500",
  },
  saveBtn: {
    backgroundColor: colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
  },
  disabled: {
    opacity: 0.5,
  },
  saveText: {
    fontSize: 13,
    color: colors.surface,
    fontWeight: "600",
  },
});

