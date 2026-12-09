import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import {
  buildPopularDestinations,
  formatHomeYatraDates,
  resolveDestinationImageKey,
} from "../apps/mobile/src/features/home/homeDataHelpers.ts";

const root = resolve(import.meta.dirname, "..");

function readRepoFile(relPath: string): string {
  return readFileSync(resolve(root, relPath), "utf8");
}

test("homeTheme tokens match exact specified color palette", () => {
  const themeSrc = readRepoFile("apps/mobile/src/theme.ts");
  for (const [token, hex] of [
    ["PRIMARY_PURPLE", "#6845B8"],
    ["DEEP_PURPLE", "#38245F"],
    ["ACCENT_PURPLE", "#8B5CF6"],
    ["LIGHT_LAVENDER", "#F2EDFA"],
    ["SOFT_BACKGROUND", "#FAF7FF"],
    ["WHITE", "#FFFFFF"],
    ["PRIMARY_TEXT", "#25212D"],
    ["SECONDARY_TEXT", "#817B8B"],
    ["BORDER", "#E9E6ED"],
    ["SUCCESS", "#23865B"],
    ["NOTIFICATION_DOT", "#FF6B6B"],
  ]) {
    assert.match(themeSrc, new RegExp(`${token}:\\s*["']${hex}["']`));
  }
});

test("homeDataHelpers formats Yatra dates and maps Supabase destinations accurately", () => {
  assert.equal(formatHomeYatraDates("2027-01-12", "2027-01-16"), "12 – 16 Jan 2027");
  assert.equal(formatHomeYatraDates("2027-01-29", "2027-02-02"), "29 Jan – 2 Feb 2027");
  assert.equal(formatHomeYatraDates("2026-12-30", "2027-01-03"), "30 Dec 2026 – 3 Jan 2027");

  assert.equal(resolveDestinationImageKey("Shatrunjaya Palitana"), "palitana");
  assert.equal(resolveDestinationImageKey("Mount Girnar"), "girnar");
  assert.equal(resolveDestinationImageKey("Shikharji"), "shikharji");
  assert.equal(resolveDestinationImageKey("Ranakpur Temple"), "ranakpur");

  const popular = buildPopularDestinations([
    { id: "dest-1", name: "Shikharji", is_popular: true },
    { id: "dest-2", name: "Palitana", is_popular: true },
    { id: "dest-3", name: "Girnar", is_popular: true },
  ]);
  assert.equal(popular.length, 3);
  assert.deepEqual(
    popular.map((d) => [d.displayName, d.destinationId, d.imageKey]),
    [
      ["Girnar Hills", "dest-3", "girnar"],
      ["Palitana", "dest-2", "palitana"],
      ["Shikharji", "dest-1", "shikharji"],
    ],
  );
});

test("all 11 Traveller Home components exist with required Lucide icons, scroll navbar, and 4 bottom tabs", () => {
  const requiredFiles = [
    "apps/mobile/src/features/home/TravellerHomeScreen.tsx",
    "apps/mobile/src/features/home/TravellerHomeNavbar.tsx",
    "apps/mobile/src/features/home/HomeHeroSection.tsx",
    "apps/mobile/src/features/home/HomeSearchBar.tsx",
    "apps/mobile/src/features/home/HomeQuickActions.tsx",
    "apps/mobile/src/features/home/QuickActionItem.tsx",
    "apps/mobile/src/features/home/FeaturedYatrasSection.tsx",
    "apps/mobile/src/features/home/FeaturedYatraCard.tsx",
    "apps/mobile/src/features/home/DestinationSection.tsx",
    "apps/mobile/src/features/home/DestinationCard.tsx",
    "apps/mobile/src/features/home/TravellerBottomNavigation.tsx",
  ];
  for (const rel of requiredFiles) {
    assert.equal(existsSync(resolve(root, rel)), true, `Missing ${rel}`);
  }

  const navbarSrc = readRepoFile("apps/mobile/src/features/home/TravellerHomeNavbar.tsx");
  assert.match(navbarSrc, /SCROLL_THRESHOLD_PX\s*=\s*12/);
  assert.match(navbarSrc, /Animated\.timing/);
  assert.match(navbarSrc, /Bell/);
  assert.match(navbarSrc, /JainVerseMark/);
  assert.equal(/profile|avatar|settings/i.test(navbarSrc), false);

  const heroSrc = readRepoFile("apps/mobile/src/features/home/HomeHeroSection.tsx");
  assert.match(heroSrc, /Sacred[\s\S]*Jain Yatras/);
  assert.match(heroSrc, /Discover, book and travel to holy Jain pilgrimage destinations/);
  assert.match(heroSrc, /shikharji\.jpg/);

  const searchSrc = readRepoFile("apps/mobile/src/features/home/HomeSearchBar.tsx");
  assert.match(searchSrc, /Search Yatra, destination, or organiser/);

  const quickSrc = readRepoFile("apps/mobile/src/features/home/HomeQuickActions.tsx");
  for (const symbol of ["Landmark", "CalendarDays", "UsersRound", "Ticket", "Destinations", "Upcoming", "Organisers", "My Bookings"]) {
    assert.match(quickSrc, new RegExp(symbol));
  }

  const navSrc = readRepoFile("apps/mobile/src/features/home/TravellerBottomNavigation.tsx");
  for (const symbol of ["House", "Search", "MessagesSquare", "UserRound"]) {
    assert.match(navSrc, new RegExp(symbol));
  }
  assert.equal(/Wishlist|Saved/i.test(navSrc), false);

  const tabsLayout = readRepoFile("apps/mobile/app/user/(tabs)/_layout.tsx");
  assert.match(tabsLayout, /TravellerBottomNavigation/);
});

test("TravellerHomeScreen integrates live Supabase queries without hardcoded fake Yatras", () => {
  const screenSrc = readRepoFile("apps/mobile/src/features/home/TravellerHomeScreen.tsx");
  assert.match(screenSrc, /\.from\("yatra_cards"\)/);
  assert.match(screenSrc, /\.from\("destinations"\)/);
  assert.match(screenSrc, /list_popular_organisers/);
  assert.match(screenSrc, /refreshUnreadNotifications/);
  assert.equal(/₹14,500/.test(screenSrc), false);
});

