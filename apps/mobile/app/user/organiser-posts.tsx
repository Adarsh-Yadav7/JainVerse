import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { Camera } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import {
  Animated,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/src/features/auth/SessionProvider";
import type { HomeOrganiserPostItem } from "@/src/features/home/homeDataHelpers";
import { fetchPublishedOrganiserPosts } from "@/src/features/home/organiserPostsHelpers";
import { OrganiserPostCard } from "@/src/features/home/OrganiserPostsSection";
import {
  getTravellerNavbarHeight,
  TravellerHomeNavbar,
  useTravellerHomeNavbarScroll,
} from "@/src/features/home/TravellerHomeNavbar";
import { HomeFeedCardSkeleton } from "@/src/features/home/UserLoader";
import { homeTheme } from "@/src/theme";

export default function OrganiserPostsFeedScreen() {
  const { unreadNotificationsCount, refreshUnreadNotifications } = useSession();
  const insets = useSafeAreaInsets();
  const navbarHeight = getTravellerNavbarHeight(insets.top);
  const { backdropOpacity, onScroll } = useTravellerHomeNavbarScroll();

  const [posts, setPosts] = useState<HomeOrganiserPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const list = await fetchPublishedOrganiserPosts(50);
      setPosts(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organiser posts.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void refreshUnreadNotifications();
    }, [refreshUnreadNotifications]),
  );

  return (
    <View style={s.root}>
      <Animated.ScrollView
        style={s.scroll}
        contentContainerStyle={[
          s.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={onScroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void Promise.all([load(true), refreshUnreadNotifications()])}
            tintColor={homeTheme.colors.PRIMARY_PURPLE}
            colors={[homeTheme.colors.PRIMARY_PURPLE]}
            progressViewOffset={navbarHeight}
          />
        }
      >
        <LinearGradient
          colors={["#F6F2FC", "#EFE8FA", homeTheme.colors.SOFT_BACKGROUND]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[s.heroHeader, { paddingTop: navbarHeight + 10 }]}
        >
          <Text style={s.title}>Organiser Posts</Text>
          <Text style={s.subtitle}>
            Latest trip memories shared by organisers, newest first
          </Text>
        </LinearGradient>

        <View style={s.body}>
          {loading ? (
            <>
              <HomeFeedCardSkeleton />
              <HomeFeedCardSkeleton />
            </>
          ) : error ? (
            <View style={s.stateCard}>
              <Text style={s.stateTitle}>Unable to load organiser posts</Text>
              <Text style={s.stateBody}>{error}</Text>
              <Pressable onPress={() => void load()} style={s.retryBtn}>
                <Text style={s.retryText}>Try again</Text>
              </Pressable>
            </View>
          ) : posts.length === 0 ? (
            <View style={s.emptyCard}>
              <View style={s.emptyIconBox}>
                <Camera size={20} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <Text style={s.stateTitle}>No organiser posts yet</Text>
              <Text style={[s.stateBody, { textAlign: "center" }]}>
                Photos posted by organisers after completing Yatras will appear here.
              </Text>
            </View>
          ) : (
            posts.map((post) => (
              <OrganiserPostCard
                key={post.id}
                post={post}
                onSelectOrganiser={(organiserId) =>
                  router.push({ pathname: "/user/organiser/[id]", params: { id: organiserId } })
                }
              />
            ))
          )}
        </View>
      </Animated.ScrollView>

      <TravellerHomeNavbar
        backdropOpacity={backdropOpacity}
        unreadCount={unreadNotificationsCount}
        showBack
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scroll: {
    flex: 1,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
  },
  scrollContent: {
    flexGrow: 1,
  },
  heroHeader: {
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 3,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: "700",
    letterSpacing: -0.3,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  body: {
    paddingHorizontal: 18,
    gap: 14,
  },
  stateCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 16,
    gap: 6,
    alignItems: "flex-start",
  },
  emptyCard: {
    backgroundColor: homeTheme.colors.WHITE,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    padding: 24,
    gap: 8,
    alignItems: "center",
  },
  emptyIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  stateTitle: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  stateBody: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    lineHeight: 17,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  retryBtn: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  retryText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 12,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
});
