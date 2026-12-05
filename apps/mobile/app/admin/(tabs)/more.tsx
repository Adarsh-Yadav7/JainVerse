import { router } from "expo-router";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";

export default function AdminMore() {
  const { signOut } = useSession();
  return (
    <Screen>
      <Title>Admin sections</Title>
      <Card>
        <Muted>Directory & operations</Muted>
        <Button label="Travellers" onPress={() => router.push("/admin/users")} />
        <Button
          label="Traveller reports"
          tone="ghost"
          onPress={() => router.push("/admin/reports")}
        />
        <Button label="Payments & refunds" tone="ghost" onPress={() => router.push("/admin/payments")} />
        <Button
          label="Complaints & moderation"
          tone="ghost"
          onPress={() => router.push("/admin/complaints")}
        />
        <Button
          label="Photo galleries moderation"
          tone="ghost"
          onPress={() => router.push("/admin/galleries")}
        />
        <Button label="Audit logs" tone="ghost" onPress={() => router.push("/admin/audit-logs")} />
        <Button label="Platform settings" tone="ghost" onPress={() => router.push("/admin/settings")} />
      </Card>
      <Button
        label="Log out"
        tone="danger"
        onPress={() => void signOut().then(() => router.replace("/login"))}
      />
    </Screen>
  );
}
