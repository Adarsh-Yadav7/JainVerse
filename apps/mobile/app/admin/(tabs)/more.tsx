import { router } from "expo-router";
import { Button, Screen, Title } from "@/src/components/ui";
import { useSession } from "@/src/features/auth/SessionProvider";

export default function AdminMore() {
  const { signOut } = useSession();
  return (
    <Screen>
      <Title>Manage</Title>
      <Button label="Users" onPress={() => router.push("/admin/users")} />
      <Button label="Payments" tone="ghost" onPress={() => router.push("/admin/payments")} />
      <Button label="Reviews and complaints" tone="ghost" onPress={() => router.push("/admin/complaints")} />
      <Button label="Platform settings" tone="ghost" onPress={() => router.push("/admin/settings")} />
      <Button label="Log out" tone="danger" onPress={() => void signOut().then(() => router.replace("/login"))} />
    </Screen>
  );
}
