import { CalendarDays, Landmark, Ticket, UsersRound } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { QuickActionItem } from "@/src/features/home/QuickActionItem";
import { homeTheme } from "@/src/theme";

type Props = {
  onDestinations: () => void;
  onUpcoming: () => void;
  onOrganisers: () => void;
  onMyBookings: () => void;
};

/** Four equal-width horizontal quick-access shortcuts below the Home search bar. */
export function HomeQuickActions({
  onDestinations,
  onUpcoming,
  onOrganisers,
  onMyBookings,
}: Props) {
  const iconColor = homeTheme.colors.DEEP_PURPLE;

  return (
    <View style={styles.row}>
      <QuickActionItem
        label="Destinations"
        icon={<Landmark size={23} strokeWidth={1.85} color={iconColor} />}
        onPress={onDestinations}
      />
      <QuickActionItem
        label="Upcoming"
        icon={<CalendarDays size={23} strokeWidth={1.85} color={iconColor} />}
        onPress={onUpcoming}
      />
      <QuickActionItem
        label="Organisers"
        icon={<UsersRound size={23} strokeWidth={1.85} color={iconColor} />}
        onPress={onOrganisers}
      />
      <QuickActionItem
        label="My Bookings"
        icon={<Ticket size={23} strokeWidth={1.85} color={iconColor} />}
        onPress={onMyBookings}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    marginTop: 14,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
});

