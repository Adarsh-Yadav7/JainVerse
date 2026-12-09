import type { ImageSourcePropType } from "react-native";
import type { DestinationImageKey } from "@/src/features/home/homeDataHelpers";

export const DESTINATION_IMAGE_ASSETS: Record<DestinationImageKey, ImageSourcePropType> = {
  girnar: require("../../../assets/banners/girnar.jpg"),
  palitana: require("../../../assets/banners/palitana.jpg"),
  shikharji: require("../../../assets/banners/shikharji.jpg"),
  ranakpur: require("../../../assets/banners/ranakpur.jpg"),
};

