import type { ImageSourcePropType } from "react-native";

export type HomeBannerItem = {
  id: string;
  title: string;
  subtitle: string;
  cta: string;
  siteLabel: string;
  image: ImageSourcePropType;
};

/**
 * Bundled Phase 1 promotional banners for the Home discovery carousel.
 * Typed with ImageSourcePropType so remote CMS banners can be merged later
 * without changing the carousel component.
 */
export const HOME_BANNERS: HomeBannerItem[] = [
  {
    id: "shikharji",
    title: "EXPLORE JAIN YATRAS",
    subtitle: "Join spiritual journeys to sacred Jain pilgrimage sites.",
    cta: "Explore Now →",
    siteLabel: "Shri Sammed Shikharji",
    image: require("../../../assets/banners/shikharji.jpg"),
  },
  {
    id: "palitana",
    title: "SACRED SHATRUNJAYA",
    subtitle: "Walk the serene marble paths of Palitana with trusted organisers.",
    cta: "Explore Now →",
    siteLabel: "Palitana Temples",
    image: require("../../../assets/banners/palitana.jpg"),
  },
  {
    id: "ranakpur",
    title: "RANAKPUR & RAJASTHAN",
    subtitle: "Discover timeless Jain architecture and peaceful group pilgrimages.",
    cta: "Explore Now →",
    siteLabel: "Ranakpur Temple",
    image: require("../../../assets/banners/ranakpur.jpg"),
  },
  {
    id: "girnar",
    title: "MOUNT GIRNAR DARSHAN",
    subtitle: "Plan safe, well-organized departures from your home city.",
    cta: "Explore Now →",
    siteLabel: "Girnar Tirth",
    image: require("../../../assets/banners/girnar.jpg"),
  },
];
