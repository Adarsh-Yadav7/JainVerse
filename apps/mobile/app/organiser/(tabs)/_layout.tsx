import { Tabs } from "expo-router";
import { CalendarIcon, ChatIcon, HomeIcon, UserIcon } from "@/src/components/Icons";
import { tabScreenOptions } from "@/src/theme";

export default function OrganiserTabs() {
  return (
    <Tabs screenOptions={tabScreenOptions}>
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => <HomeIcon color={color} />,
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
        name="chats"
        options={{
          title: "Group Chats",
          tabBarIcon: ({ color }) => <ChatIcon color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color }) => <UserIcon color={color} />,
        }}
      />
    </Tabs>
  );
}
