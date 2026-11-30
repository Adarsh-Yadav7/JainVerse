import { Tabs } from "expo-router";
import { CalendarIcon, HomeIcon, SearchIcon, UserIcon } from "@/src/components/Icons";
import { tabScreenOptions } from "@/src/theme";

export default function AdminTabs() {
  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen
        name="home"
        options={{
          title: "Overview",
          tabBarIcon: ({ color }) => <HomeIcon color={color} />,
        }}
      />
      <Tabs.Screen
        name="organisers"
        options={{
          title: "Organisers",
          tabBarIcon: ({ color }) => <UserIcon color={color} />,
        }}
      />
      <Tabs.Screen
        name="yatras"
        options={{
          title: "Yatras",
          tabBarIcon: ({ color }) => <CalendarIcon color={color} size={18} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarIcon: ({ color }) => <SearchIcon color={color} />,
        }}
      />
    </Tabs>
  );
}
