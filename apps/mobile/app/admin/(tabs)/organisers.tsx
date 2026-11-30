import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Card, ErrorText, Field, Muted, Pill, Title } from "@/src/components/ui";
import { invoke, rpc, uploadImage } from "@/src/services/api";
import { colors } from "@/src/theme";

type Organiser = {
  id: string;
  organiser_name: string;
  email: string | null;
  mobile: string | null;
  upi_id: string | null;
  upi_qr_path: string | null;
  verification_status: string;
  account_status: string;
  is_featured: boolean;
  admin_notes: string | null;
};

type OrgFilter = "all" | "verified" | "unverified" | "suspended";

export default function AdminOrganisers() {
  const [rows, setRows] = useState<Organiser[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<OrgFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await rpc<Organiser[]>("admin_list_organisers");
      setRows(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organisers.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      const qOk =
        !q ||
        row.organiser_name.toLowerCase().includes(q) ||
        (row.email ?? "").toLowerCase().includes(q);
      const fOk =
        filter === "all" ||
        (filter === "verified" && row.verification_status === "verified") ||
        (filter === "unverified" && row.verification_status !== "verified") ||
        (filter === "suspended" && row.account_status !== "active");
      return qOk && fOk;
    });
  }, [rows, query, filter]);

  async function update(row: Organiser, patch: Partial<Organiser>) {
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      await rpc("admin_update_organiser", {
        p_id: row.id,
        p_verification: patch.verification_status ?? row.verification_status,
        p_account_status: patch.account_status ?? row.account_status,
        p_featured: patch.is_featured ?? row.is_featured,
        p_notes: row.admin_notes,
      });
      setMessage(`Updated ${row.organiser_name}.`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update organiser.");
    } finally {
      setBusyId(null);
    }
  }

  function confirmUpdate(row: Organiser, title: string, detail: string, patch: Partial<Organiser>) {
    Alert.alert(title, detail, [
      { text: "Cancel", style: "cancel" },
      { text: "Confirm", style: "destructive", onPress: () => void update(row, patch) },
    ]);
  }

  async function updateQr(row: Organiser) {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (picked.canceled || !picked.assets[0]) return;
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      const path = `organisers/${row.id}/qr-${Date.now()}.jpg`;
      await uploadImage("yatra-media", path, picked.assets[0].uri);
      await rpc("admin_update_organiser_qr", {
        p_id: row.id,
        p_upi_id: row.upi_id,
        p_upi_qr_path: path,
      });
      setMessage(`Updated payment QR for ${row.organiser_name}.`);
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update payment QR.");
    } finally {
      setBusyId(null);
    }
  }

  async function sendSetupLink(row: Organiser) {
    setBusyId(row.id);
    setError(null);
    setMessage(null);
    try {
      const result = await invoke<{ setup_link: string; email: string }>("create-organiser", {
        action: "reset",
        organiser_id: row.id,
      });
      setMessage(`Generated one-time setup link for ${result.email}.`);
      await Share.share({
        message: `JainVerse organiser setup/reset link for ${result.email}: ${result.setup_link}`,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not generate setup link. Deploy the updated create-organiser function first.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void load(true)}
            tintColor={colors.purple}
          />
        }
      >
        <Title>Organisers</Title>
        <Button label="Create organiser" onPress={() => router.push("/admin/organiser-form")} />

        <Field label="Search by name or email" value={query} onChangeText={setQuery} autoCapitalize="none" />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(
            [
              ["all", "All"],
              ["verified", "Verified"],
              ["unverified", "Unverified / revoked"],
              ["suspended", "Suspended"],
            ] as [OrgFilter, string][]
          ).map(([key, label]) => {
            const active = filter === key;
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {message ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading organisers…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Text style={styles.emptyTitle}>No organisers match</Text>
            <Muted>Create an organiser account or clear the search filter.</Muted>
          </Card>
        ) : (
          visible.map((row) => {
            const isBusy = busyId === row.id;
            const isActive = row.account_status === "active";
            return (
              <Card key={row.id}>
                <View style={styles.cardTop}>
                  <Text style={styles.orgName}>{row.organiser_name}</Text>
                  <Pill label={row.verification_status} />
                </View>
                <Muted>
                  {row.email || "No email"} · {row.mobile || "No mobile"}
                </Muted>
                <Muted>
                  UPI: {row.upi_id || "—"} · {row.upi_qr_path ? "Default QR uploaded" : "No default QR"}
                </Muted>
                <View style={styles.badgeRow}>
                  <Pill label={`Account: ${row.account_status}`} />
                  {row.is_featured ? <Pill label="Featured" /> : null}
                </View>
                <View style={styles.actionRow}>
                  <View style={{ flex: 1 }}>
                    {row.verification_status !== "verified" ? (
                      <Button
                        label="Verify"
                        tone="ghost"
                        busy={isBusy}
                        onPress={() => void update(row, { verification_status: "verified" })}
                      />
                    ) : (
                      <Button
                        label="Revoke verify"
                        tone="ghost"
                        busy={isBusy}
                        onPress={() =>
                          confirmUpdate(
                            row,
                            "Revoke verification?",
                            `Remove verified status from ${row.organiser_name}?`,
                            { verification_status: "revoked" },
                          )
                        }
                      />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={isActive ? "Suspend" : "Activate"}
                      tone={isActive ? "danger" : "ghost"}
                      busy={isBusy}
                      onPress={() =>
                        isActive
                          ? confirmUpdate(
                              row,
                              "Suspend organiser?",
                              `${row.organiser_name} will not be able to publish or manage Yatras.`,
                              { account_status: "suspended" },
                            )
                          : void update(row, { account_status: "active" })
                      }
                    />
                  </View>
                </View>
                <View style={styles.actionRow}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={row.is_featured ? "Unfeature" : "Feature"}
                      tone="ghost"
                      busy={isBusy}
                      onPress={() => void update(row, { is_featured: !row.is_featured })}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label="Send setup link"
                      tone="ghost"
                      busy={isBusy}
                      onPress={() => void sendSetupLink(row)}
                    />
                  </View>
                </View>
                <View style={styles.actionRow}>
                  <View style={{ flex: 1 }}>
                    <Button
                      label={row.upi_qr_path ? "Replace QR" : "Upload QR"}
                      tone="ghost"
                      busy={isBusy}
                      onPress={() => void updateQr(row)}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button
                      label="View public profile"
                      tone="ghost"
                      onPress={() => router.push({ pathname: "/user/organiser/[id]", params: { id: row.id } })}
                    />
                  </View>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 40 },
  chipRow: { gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.bgSoft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.purple, borderColor: colors.purple },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.ink },
  chipTextActive: { color: colors.white },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  orgName: { fontSize: 16, fontWeight: "700", color: colors.ink, flex: 1 },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  actionRow: { flexDirection: "row", gap: 8 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: colors.ink },
  successBox: {
    backgroundColor: colors.successSoft,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successText: { color: colors.success, fontSize: 13, fontWeight: "600" },
});
