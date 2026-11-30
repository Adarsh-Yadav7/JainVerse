import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, ErrorText, Field, Muted, Pill, Title } from "@/src/components/ui";
import { rpc } from "@/src/services/api";
import { colors } from "@/src/theme";

type AuditLogRow = {
  id: string;
  actor_id: string | null;
  actor_name: string;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
};

type LogFilter = "all" | "organiser" | "profile" | "yatra" | "moderation" | "payment";

export default function AdminAuditLogsScreen() {
  const [rows, setRows] = useState<AuditLogRow[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<LogFilter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await rpc<AuditLogRow[]>("admin_list_audit_logs", { p_limit: 250 });
      setRows(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load audit logs.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      const payloadStr = JSON.stringify(row.payload ?? {}).toLowerCase();
      const qOk =
        !q ||
        row.action.toLowerCase().includes(q) ||
        row.entity_type.toLowerCase().includes(q) ||
        (row.entity_id ?? "").toLowerCase().includes(q) ||
        row.actor_name.toLowerCase().includes(q) ||
        payloadStr.includes(q);
      const fOk =
        filter === "all" ||
        (filter === "moderation" &&
          ["gallery", "gallery_photo", "review", "complaint"].includes(row.entity_type)) ||
        row.entity_type === filter;
      return qOk && fOk;
    });
  }, [rows, query, filter]);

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
        <View style={styles.topBar}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Text style={styles.backText}>← Back</Text>
          </Pressable>
          <Text style={styles.countText}>{visible.length} events</Text>
        </View>

        <Title>Audit logs</Title>
        <Muted>
          Immutable record of Admin and sensitive platform actions. Logs cannot be edited or deleted from the Admin UI.
        </Muted>

        <Field label="Search action, actor, entity ID, or reason" value={query} onChangeText={setQuery} autoCapitalize="none" />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(
            [
              ["all", "All"],
              ["organiser", "Organisers"],
              ["profile", "Travellers"],
              ["yatra", "Yatras"],
              ["moderation", "Moderation"],
              ["payment", "Payments"],
            ] as [LogFilter, string][]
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

        <ErrorText>{error}</ErrorText>

        {loading && rows.length === 0 ? (
          <Card>
            <ActivityIndicator color={colors.purple} />
            <Muted>Loading audit trail…</Muted>
          </Card>
        ) : visible.length === 0 ? (
          <Card>
            <Muted>No audit entries match your search.</Muted>
          </Card>
        ) : (
          visible.map((row) => {
            const reason =
              typeof row.payload?.reason === "string" && row.payload.reason.trim()
                ? row.payload.reason.trim()
                : null;
            return (
              <Card key={row.id}>
                <View style={styles.cardTop}>
                  <Text style={styles.actionText}>{row.action.replace(/_/g, " ")}</Text>
                  <Pill label={row.entity_type} />
                </View>
                <Muted>
                  Actor: {row.actor_name} ({row.actor_id ? row.actor_id.slice(0, 8) : "system"})
                </Muted>
                <Muted>
                  Entity ID: {row.entity_id ?? "—"} · {row.created_at.slice(0, 19).replace("T", " ")} UTC
                </Muted>
                {reason ? <Text style={styles.reasonText}>Reason: {reason}</Text> : null}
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
  topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  backBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.purpleSoft,
  },
  backText: { fontSize: 13, fontWeight: "700", color: colors.purpleDark },
  countText: { fontSize: 13, fontWeight: "700", color: colors.muted },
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
  actionText: { fontSize: 15, fontWeight: "700", color: colors.ink, textTransform: "capitalize", flex: 1 },
  reasonText: { fontSize: 13.5, fontWeight: "600", color: colors.purpleDark },
});

