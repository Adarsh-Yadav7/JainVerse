import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  getTravellerBottomClearance,
  TravellerBottomNavigation,
} from "@/src/features/home/TravellerBottomNavigation";
import { homeTheme } from "@/src/theme";

export default function UserTabs() {
  const insets = useSafeAreaInsets();
  const tabClearance = getTravellerBottomClearance(insets.bottom);

  return (
    <Tabs
      tabBar={(props) => <TravellerBottomNavigation {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          sceneStyle: { backgroundColor: homeTheme.colors.SOFT_BACKGROUND },
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
          sceneStyle: { backgroundColor: homeTheme.colors.WHITE, paddingBottom: tabClearance },
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          title: "Chats",
          sceneStyle: { backgroundColor: homeTheme.colors.WHITE, paddingBottom: tabClearance },
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: "Notifications",
          href: null,
          sceneStyle: { backgroundColor: homeTheme.colors.WHITE, paddingBottom: tabClearance },
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          sceneStyle: { backgroundColor: homeTheme.colors.WHITE, paddingBottom: tabClearance },
        }}
      />
    </Tabs>
  );
}
