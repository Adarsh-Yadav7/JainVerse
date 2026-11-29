import { Text, View, type ColorValue } from "react-native";
import { colors } from "@/src/theme";

type IconProps = {
  color?: ColorValue;
  size?: number;
};

/** Clean geometric outline icons using pure React Native views (zero native deps). */
export function HomeIcon({ color = colors.muted, size = 20 }: IconProps) {
  const s = size / 20;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 11 * s,
          height: 11 * s,
          borderTopWidth: 1.8,
          borderLeftWidth: 1.8,
          borderColor: color,
          transform: [{ rotate: "45deg" }],
          marginBottom: -4 * s,
        }}
      />
      <View
        style={{
          width: 13 * s,
          height: 9 * s,
          borderLeftWidth: 1.8,
          borderRightWidth: 1.8,
          borderBottomWidth: 1.8,
          borderColor: color,
          borderBottomLeftRadius: 2 * s,
          borderBottomRightRadius: 2 * s,
        }}
      />
    </View>
  );
}

export function SearchIcon({ color = colors.muted, size = 20 }: IconProps) {
  const s = size / 20;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 12 * s,
          height: 12 * s,
          borderRadius: 6 * s,
          borderWidth: 1.8,
          borderColor: color,
          marginRight: 3 * s,
          marginBottom: 3 * s,
        }}
      />
      <View
        style={{
          width: 6 * s,
          height: 1.9,
          backgroundColor: color,
          borderRadius: 1,
          position: "absolute",
          right: 2.5 * s,
          bottom: 3.5 * s,
          transform: [{ rotate: "45deg" }],
        }}
      />
    </View>
  );
}

export function ChatIcon({ color = colors.muted, size = 20 }: IconProps) {
  const s = size / 20;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 16 * s,
          height: 12.5 * s,
          borderRadius: 6 * s,
          borderBottomLeftRadius: 1.5 * s,
          borderWidth: 1.8,
          borderColor: color,
        }}
      />
    </View>
  );
}

export function BellIcon({ color = colors.muted, size = 20 }: IconProps) {
  const s = size / 20;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 12 * s,
          height: 12 * s,
          borderTopLeftRadius: 6 * s,
          borderTopRightRadius: 6 * s,
          borderWidth: 1.8,
          borderBottomWidth: 0,
          borderColor: color,
        }}
      />
      <View
        style={{
          width: 15.5 * s,
          height: 1.8,
          backgroundColor: color,
          borderRadius: 1,
        }}
      />
      <View
        style={{
          width: 4 * s,
          height: 2.2 * s,
          borderBottomLeftRadius: 2 * s,
          borderBottomRightRadius: 2 * s,
          borderWidth: 1.6,
          borderTopWidth: 0,
          borderColor: color,
          marginTop: 0.5,
        }}
      />
    </View>
  );
}

export function UserIcon({ color = colors.muted, size = 20 }: IconProps) {
  const s = size / 20;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center", gap: 1.5 * s }}>
      <View
        style={{
          width: 7.5 * s,
          height: 7.5 * s,
          borderRadius: 3.75 * s,
          borderWidth: 1.8,
          borderColor: color,
        }}
      />
      <View
        style={{
          width: 13.5 * s,
          height: 6.5 * s,
          borderTopLeftRadius: 7 * s,
          borderTopRightRadius: 7 * s,
          borderWidth: 1.8,
          borderBottomWidth: 0,
          borderColor: color,
        }}
      />
    </View>
  );
}

export function PinIcon({ color = colors.purple, size = 14 }: IconProps) {
  const s = size / 14;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 9 * s,
          height: 9 * s,
          borderRadius: 4.5 * s,
          borderBottomRightRadius: 1 * s,
          borderWidth: 1.6,
          borderColor: color,
          transform: [{ rotate: "45deg" }],
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: 2.8 * s,
            height: 2.8 * s,
            borderRadius: 1.4 * s,
            backgroundColor: color,
          }}
        />
      </View>
    </View>
  );
}

export function CalendarIcon({ color = colors.purple, size = 13 }: IconProps) {
  const s = size / 13;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 11 * s,
          height: 10 * s,
          borderRadius: 2.2 * s,
          borderWidth: 1.5,
          borderColor: color,
          overflow: "hidden",
        }}
      >
        <View style={{ height: 3 * s, borderBottomWidth: 1.2, borderBottomColor: color }} />
      </View>
    </View>
  );
}

export function StarBadgeIcon({ color = colors.gold, size = 12 }: IconProps) {
  return <Text style={{ color, fontSize: size, lineHeight: size + 2 }}>★</Text>;
}
