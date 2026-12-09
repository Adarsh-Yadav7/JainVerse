import { View, type ColorValue } from "react-native";
import { adminColors } from "@/src/admin/theme";

export type AdminIconProps = {
  color?: ColorValue;
  size?: number;
  strokeWidth?: number;
};

export function OverviewIcon({
  color = adminColors.mutedForeground,
  size = 22,
  strokeWidth = 1.8,
}: AdminIconProps) {
  const s = size / 22;
  const rect = (w: number, h: number) => ({
    width: w * s,
    height: h * s,
    borderRadius: 2 * s,
    borderWidth: strokeWidth,
    borderColor: color,
  });
  return (
    <View
      style={{
        width: size,
        height: size,
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        gap: 2.5 * s,
      }}
    >
      <View style={{ gap: 2.5 * s }}>
        <View style={rect(7, 9.5)} />
        <View style={rect(7, 5)} />
      </View>
      <View style={{ gap: 2.5 * s }}>
        <View style={rect(7, 5)} />
        <View style={rect(7, 9.5)} />
      </View>
    </View>
  );
}

export function OrganisersIcon({
  color = adminColors.mutedForeground,
  size = 22,
  strokeWidth = 1.8,
}: AdminIconProps) {
  const s = size / 22;
  return (
    <View style={{ width: size, height: size, justifyContent: "center", alignItems: "center" }}>
      <View style={{ width: 17 * s, height: 15 * s, position: "relative" }}>
        {/* Primary person */}
        <View
          style={{
            position: "absolute",
            left: 2.5 * s,
            top: 0.5 * s,
            width: 6.2 * s,
            height: 6.2 * s,
            borderRadius: 3.1 * s,
            borderWidth: strokeWidth,
            borderColor: color,
          }}
        />
        <View
          style={{
            position: "absolute",
            left: 0.5 * s,
            bottom: 0.5 * s,
            width: 10.5 * s,
            height: 6.2 * s,
            borderTopLeftRadius: 5 * s,
            borderTopRightRadius: 5 * s,
            borderBottomLeftRadius: 1.5 * s,
            borderBottomRightRadius: 1.5 * s,
            borderWidth: strokeWidth,
            borderColor: color,
          }}
        />
        {/* Secondary person */}
        <View
          style={{
            position: "absolute",
            right: 1.8 * s,
            top: 1.8 * s,
            width: 4.8 * s,
            height: 4.8 * s,
            borderRadius: 2.4 * s,
            borderWidth: strokeWidth,
            borderColor: color,
          }}
        />
        <View
          style={{
            position: "absolute",
            right: 0.5 * s,
            bottom: 0.5 * s,
            width: 5.5 * s,
            height: 5.4 * s,
            borderTopRightRadius: 4 * s,
            borderBottomRightRadius: 1.5 * s,
            borderTopWidth: strokeWidth,
            borderRightWidth: strokeWidth,
            borderBottomWidth: strokeWidth,
            borderColor: color,
          }}
        />
      </View>
    </View>
  );
}

export function YatrasIcon({
  color = adminColors.mutedForeground,
  size = 22,
  strokeWidth = 1.8,
}: AdminIconProps) {
  const s = size / 22;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View
          style={{
            width: 5.5 * s,
            height: 13 * s,
            borderWidth: strokeWidth,
            borderColor: color,
            borderTopLeftRadius: 2 * s,
            borderBottomLeftRadius: 2 * s,
            transform: [{ skewY: "-10deg" }],
          }}
        />
        <View
          style={{
            width: 5.5 * s,
            height: 13 * s,
            borderTopWidth: strokeWidth,
            borderBottomWidth: strokeWidth,
            borderColor: color,
            marginHorizontal: -0.5 * s,
            transform: [{ skewY: "10deg" }],
          }}
        />
        <View
          style={{
            width: 5.5 * s,
            height: 13 * s,
            borderWidth: strokeWidth,
            borderColor: color,
            borderTopRightRadius: 2 * s,
            borderBottomRightRadius: 2 * s,
            transform: [{ skewY: "-10deg" }],
          }}
        />
      </View>
    </View>
  );
}

export function MoreGridIcon({
  color = adminColors.mutedForeground,
  size = 22,
  strokeWidth = 1.9,
}: AdminIconProps) {
  const s = size / 22;
  const line = { width: 15 * s, height: strokeWidth, borderRadius: 1, backgroundColor: color };
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center", gap: 3.6 * s }}>
      <View style={line} />
      <View style={line} />
      <View style={line} />
    </View>
  );
}

export function BellOutlineIcon({ color = adminColors.foreground, size = 19, strokeWidth = 1.75 }: AdminIconProps) {
  const s = size / 20;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 11.5 * s,
          height: 11 * s,
          borderTopLeftRadius: 5.75 * s,
          borderTopRightRadius: 5.75 * s,
          borderBottomLeftRadius: 2 * s,
          borderBottomRightRadius: 2 * s,
          borderWidth: strokeWidth,
          borderColor: color,
        }}
      />
      <View style={{ width: 14.5 * s, height: strokeWidth, backgroundColor: color, borderRadius: 1 }} />
      <View
        style={{
          width: 3.5 * s,
          height: 2.2 * s,
          borderBottomLeftRadius: 2 * s,
          borderBottomRightRadius: 2 * s,
          backgroundColor: color,
          marginTop: 1 * s,
        }}
      />
    </View>
  );
}

export function SearchOutlineIcon({ color = adminColors.mutedForeground, size = 17, strokeWidth = 1.75 }: AdminIconProps) {
  const s = size / 20;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 11.5 * s,
          height: 11.5 * s,
          borderRadius: 6 * s,
          borderWidth: strokeWidth,
          borderColor: color,
          marginRight: 3 * s,
          marginBottom: 3 * s,
        }}
      />
      <View
        style={{
          width: 5.5 * s,
          height: strokeWidth,
          backgroundColor: color,
          borderRadius: 1,
          position: "absolute",
          right: 2.2 * s,
          bottom: 3.2 * s,
          transform: [{ rotate: "45deg" }],
        }}
      />
    </View>
  );
}

export function PlusIcon({ color = adminColors.primaryForeground, size = 16, strokeWidth = 1.9 }: AdminIconProps) {
  const s = size / 16;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: 11 * s, height: strokeWidth, borderRadius: 1, backgroundColor: color, position: "absolute" }} />
      <View style={{ width: strokeWidth, height: 11 * s, borderRadius: 1, backgroundColor: color, position: "absolute" }} />
    </View>
  );
}

export function CloseIcon({ color = adminColors.mutedForeground, size = 16, strokeWidth = 1.85 }: AdminIconProps) {
  const s = size / 16;
  const bar = {
    width: 12 * s,
    height: strokeWidth,
    borderRadius: 1,
    backgroundColor: color,
    position: "absolute" as const,
  };
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View style={[bar, { transform: [{ rotate: "45deg" }] }]} />
      <View style={[bar, { transform: [{ rotate: "-45deg" }] }]} />
    </View>
  );
}

export function ChevronLeftIcon({ color = adminColors.foreground, size = 18, strokeWidth = 1.9 }: AdminIconProps) {
  const s = size / 18;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 8 * s,
          height: 8 * s,
          borderLeftWidth: strokeWidth,
          borderBottomWidth: strokeWidth,
          borderColor: color,
          transform: [{ rotate: "45deg" }],
          marginLeft: 3 * s,
        }}
      />
    </View>
  );
}

export function ChevronRightIcon({ color = adminColors.mutedForeground, size = 16, strokeWidth = 1.8 }: AdminIconProps) {
  const s = size / 16;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 7 * s,
          height: 7 * s,
          borderRightWidth: strokeWidth,
          borderTopWidth: strokeWidth,
          borderColor: color,
          transform: [{ rotate: "45deg" }],
          marginRight: 2.5 * s,
        }}
      />
    </View>
  );
}

export function MoreDotsIcon({ color = adminColors.mutedForeground, size = 18 }: AdminIconProps) {
  const dot = { width: 3.2, height: 3.2, borderRadius: 1.6, backgroundColor: color };
  return (
    <View style={{ width: size, height: size, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 }}>
      <View style={dot} />
      <View style={dot} />
      <View style={dot} />
    </View>
  );
}

export function SlidersIcon({ color = adminColors.foreground, size = 16, strokeWidth = 1.7 }: AdminIconProps) {
  const s = size / 16;
  return (
    <View style={{ width: size, height: size, justifyContent: "space-between", paddingVertical: 2 * s }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1, height: strokeWidth, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ width: 4.5 * s, height: 4.5 * s, borderRadius: 2.5 * s, borderWidth: strokeWidth, borderColor: color, marginLeft: -2 * s, backgroundColor: adminColors.background }} />
        <View style={{ width: 4 * s, height: strokeWidth, backgroundColor: color, borderRadius: 1 }} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ width: 4 * s, height: strokeWidth, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ width: 4.5 * s, height: 4.5 * s, borderRadius: 2.5 * s, borderWidth: strokeWidth, borderColor: color, marginRight: -2 * s, backgroundColor: adminColors.background }} />
        <View style={{ flex: 1, height: strokeWidth, backgroundColor: color, borderRadius: 1 }} />
      </View>
    </View>
  );
}

export function ShieldOutlineIcon({ color = adminColors.primary, size = 18, strokeWidth = 1.7 }: AdminIconProps) {
  const s = size / 18;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 12 * s,
          height: 13.5 * s,
          borderTopLeftRadius: 2 * s,
          borderTopRightRadius: 2 * s,
          borderBottomLeftRadius: 6 * s,
          borderBottomRightRadius: 6 * s,
          borderWidth: strokeWidth,
          borderColor: color,
        }}
      />
    </View>
  );
}

export function WalletOutlineIcon({ color = adminColors.primary, size = 18, strokeWidth = 1.7 }: AdminIconProps) {
  const s = size / 18;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 14 * s,
          height: 10.5 * s,
          borderRadius: 2.5 * s,
          borderWidth: strokeWidth,
          borderColor: color,
          justifyContent: "center",
          alignItems: "flex-end",
          paddingRight: 2.5 * s,
        }}
      >
        <View style={{ width: 2.5 * s, height: 2.5 * s, borderRadius: 1.25 * s, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function FlagOutlineIcon({ color = adminColors.warning, size = 18, strokeWidth = 1.7 }: AdminIconProps) {
  const s = size / 18;
  return (
    <View style={{ width: size, height: size, justifyContent: "center", paddingLeft: 3.5 * s }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <View style={{ width: strokeWidth, height: 13 * s, backgroundColor: color, borderRadius: 1 }} />
        <View
          style={{
            width: 9 * s,
            height: 7.5 * s,
            borderWidth: strokeWidth,
            borderColor: color,
            borderTopRightRadius: 2 * s,
            borderBottomRightRadius: 2 * s,
            marginLeft: -strokeWidth,
          }}
        />
      </View>
    </View>
  );
}

export function DocumentOutlineIcon({ color = adminColors.primary, size = 18, strokeWidth = 1.7 }: AdminIconProps) {
  const s = size / 18;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 11.5 * s,
          height: 14 * s,
          borderRadius: 2.2 * s,
          borderWidth: strokeWidth,
          borderColor: color,
          padding: 2 * s,
          justifyContent: "center",
          gap: 2.2 * s,
        }}
      >
        <View style={{ height: 1.4, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ height: 1.4, width: "75%", backgroundColor: color, borderRadius: 1 }} />
      </View>
    </View>
  );
}

export function CheckOutlineIcon({ color = adminColors.success, size = 15, strokeWidth = 2 }: AdminIconProps) {
  const s = size / 15;
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 8.5 * s,
          height: 4.8 * s,
          borderLeftWidth: strokeWidth,
          borderBottomWidth: strokeWidth,
          borderColor: color,
          transform: [{ rotate: "-45deg" }],
          marginTop: -2 * s,
        }}
      />
    </View>
  );
}
