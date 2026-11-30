import { router } from "expo-router";
import { Button, Card, Muted, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";

export default function AdminMore() {
  const { signOut } = useSession();
  return (
    <Screen>
      <Title>Admin tools</Title>
      <Card>
        <Muted>Operations & moderation</Muted>
        <Button label="Travellers" onPress={() => router.push("/admin/users")} />
        <Button label="Photo galleries moderation" tone="ghost" onPress={() => router.push("/admin/galleries")} />
        <Button label="Reviews and complaints" tone="ghost" onPress={() => router.push("/admin/complaints")} />
        <Button label="Payments & exports" tone="ghost" onPress={() => router.push("/admin/payments")} />
        <Button label="Platform settings" tone="ghost" onPress={() => router.push("/admin/settings")} />
      </Card>
      <Button label="Log out" tone="danger" onPress={() => void signOut().then(() => router.replace("/login"))} />
    </Screen>
  );
}
