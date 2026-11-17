import { Tabs } from "expo-router";
import { tabScreenOptions } from "@/src/theme";

export default function OrganiserTabs() {
  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="home" options={{ title: "Dashboard" }} />
      <Tabs.Screen name="yatras" options={{ title: "Yatras" }} />
      <Tabs.Screen name="alerts" options={{ title: "Alerts" }} />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
