import { Tabs } from "expo-router";
import { AdminBottomNavigation } from "@/src/admin/components/AdminNavigation";

export default function AdminTabs() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <AdminBottomNavigation {...props} />}
    >
      <Tabs.Screen name="home" options={{ title: "Overview" }} />
      <Tabs.Screen name="organisers" options={{ title: "Organisers" }} />
      <Tabs.Screen name="yatras" options={{ title: "Yatras" }} />
      <Tabs.Screen name="more" options={{ title: "More" }} />
    </Tabs>
  );
}
