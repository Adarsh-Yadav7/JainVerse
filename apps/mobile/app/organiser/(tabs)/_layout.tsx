import { Tabs } from "expo-router";
import { OrganiserBottomNavigation } from "@/src/features/organiser/OrganiserBottomNavigation";

export default function OrganiserTabs() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <OrganiserBottomNavigation {...props} />}
    >
      <Tabs.Screen name="home" options={{ title: "Home" }} />
      <Tabs.Screen name="yatras" options={{ title: "Yatras" }} />
      <Tabs.Screen name="chats" options={{ title: "Chats" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
