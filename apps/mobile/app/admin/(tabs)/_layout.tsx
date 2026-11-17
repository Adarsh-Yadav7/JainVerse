import { Tabs } from "expo-router";
import { tabScreenOptions } from "@/src/theme";

export default function AdminTabs() {
  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen name="home" options={{ title: "Overview" }} />
      <Tabs.Screen name="organisers" options={{ title: "Organisers" }} />
      <Tabs.Screen name="yatras" options={{ title: "Yatras" }} />
      <Tabs.Screen name="more" options={{ title: "More" }} />
    </Tabs>
  );
}
