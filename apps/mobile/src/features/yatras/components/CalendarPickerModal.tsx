import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { homeTheme } from "@/src/theme";

type Props = {
  visible: boolean;
  title: string;
  selectedDate: string;
  todayDate: string;
  minDate?: string;
  rangeStart?: string;
  rangeEnd?: string;
  onSelect: (isoDate: string) => void;
  onClear?: () => void;
  onClose: () => void;
};

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return { year: y, month: m - 1, day: d };
}

export function formatShortDisplayDate(iso: string): string {
  const parts = parseIsoParts(iso);
  if (!parts) return iso;
  return `${parts.day} ${SHORT_MONTHS[parts.month] ?? ""} ${parts.year}`;
}

/**
 * Custom themed calendar sheet matching JainVerse's Spiritual Minimalism palette.
 * Defaults its active view and selection highlight to today's date when no date
 * is currently set.
 */
export function CalendarPickerModal({
  visible,
  title,
  selectedDate,
  todayDate,
  minDate,
  rangeStart,
  rangeEnd,
  onSelect,
  onClear,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();
  const effectiveMin = minDate && minDate > todayDate ? minDate : todayDate;

  const initialFocusIso = useMemo(() => {
    if (selectedDate && parseIsoParts(selectedDate)) return selectedDate;
    return effectiveMin > todayDate ? effectiveMin : todayDate;
  }, [selectedDate, effectiveMin, todayDate]);

  const [viewYear, setViewYear] = useState<number>(() => {
    const p = parseIsoParts(initialFocusIso);
    return p ? p.year : new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState<number>(() => {
    const p = parseIsoParts(initialFocusIso);
    return p ? p.month : new Date().getMonth();
  });

  useEffect(() => {
    if (!visible) return;
    const p = parseIsoParts(initialFocusIso);
    if (p) {
      setViewYear(p.year);
      setViewMonth(p.month);
    }
  }, [visible, initialFocusIso]);

  const minParts = useMemo(() => parseIsoParts(effectiveMin), [effectiveMin]);

  const canGoPrevMonth = useMemo(() => {
    if (!minParts) return true;
    return viewYear > minParts.year || (viewYear === minParts.year && viewMonth > minParts.month);
  }, [minParts, viewYear, viewMonth]);

  function goPrevMonth() {
    if (!canGoPrevMonth) return;
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  const cells = useMemo(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const list: ({ key: string; day: number; iso: string } | { key: string; day: null; iso: null })[] = [];

    for (let i = 0; i < firstWeekday; i++) {
      list.push({ key: `blank-${i}`, day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`;
      list.push({ key: iso, day: d, iso });
    }
    while (list.length < 42) {
      list.push({ key: `trail-${list.length}`, day: null, iso: null });
    }
    return list;
  }, [viewYear, viewMonth]);

  // Default highlight is today's date (or effectiveMin if To Date cannot be before From Date).
  const highlightedIso = selectedDate || (effectiveMin > todayDate ? effectiveMin : todayDate);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
          onPress={() => undefined}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <View style={styles.headerIconBadge}>
                <CalendarIcon size={16} strokeWidth={2} color={homeTheme.colors.PRIMARY_PURPLE} />
              </View>
              <View>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.subtitle}>
                  {selectedDate
                    ? `Selected: ${formatShortDisplayDate(selectedDate)}`
                    : `Default: ${formatShortDisplayDate(highlightedIso)}`}
                </Text>
              </View>
            </View>

            <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
              <X size={18} strokeWidth={2} color={homeTheme.colors.SECONDARY_TEXT} />
            </Pressable>
          </View>

          {/* Month Navigation */}
          <View style={styles.monthBar}>
            <Pressable
              onPress={goPrevMonth}
              disabled={!canGoPrevMonth}
              style={({ pressed }) => [
                styles.navArrowBtn,
                !canGoPrevMonth && styles.navArrowDisabled,
                pressed && canGoPrevMonth && { opacity: 0.7 },
              ]}
              hitSlop={6}
            >
              <ChevronLeft
                size={18}
                strokeWidth={2}
                color={canGoPrevMonth ? homeTheme.colors.DEEP_PURPLE : homeTheme.colors.BORDER}
              />
            </Pressable>

            <Text style={styles.monthTitle}>
              {MONTH_NAMES[viewMonth]} {viewYear}
            </Text>

            <Pressable
              onPress={goNextMonth}
              style={({ pressed }) => [styles.navArrowBtn, pressed && { opacity: 0.7 }]}
              hitSlop={6}
            >
              <ChevronRight size={18} strokeWidth={2} color={homeTheme.colors.DEEP_PURPLE} />
            </Pressable>
          </View>

          {/* Weekday Headers */}
          <View style={styles.weekRow}>
            {WEEKDAYS.map((day) => (
              <Text key={day} style={styles.weekLabel}>
                {day}
              </Text>
            ))}
          </View>

          {/* Day Grid */}
          <View style={styles.grid}>
            {cells.map((cell) => {
              if (!cell.iso || cell.day === null) {
                return <View key={cell.key} style={styles.cellSlot} />;
              }

              const disabled = cell.iso < effectiveMin;
              const isSelected = cell.iso === highlightedIso;
              const isToday = cell.iso === todayDate;
              const inRange =
                Boolean(rangeStart && rangeEnd) &&
                cell.iso > (rangeStart ?? "") &&
                cell.iso < (rangeEnd ?? "");

              return (
                <View key={cell.key} style={[styles.cellSlot, inRange && styles.cellInRange]}>
                  <Pressable
                    disabled={disabled}
                    onPress={() => {
                      onSelect(cell.iso!);
                      onClose();
                    }}
                    style={({ pressed }) => [
                      styles.dayCircle,
                      isToday && !isSelected && styles.dayToday,
                      isSelected && styles.daySelected,
                      pressed && !disabled && { opacity: 0.8 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        disabled && styles.dayTextDisabled,
                        isToday && !isSelected && styles.dayTextToday,
                        isSelected && styles.dayTextSelected,
                      ]}
                    >
                      {cell.day}
                    </Text>
                    {isToday ? (
                      <View
                        style={[
                          styles.todayDot,
                          isSelected && styles.todayDotSelected,
                        ]}
                      />
                    ) : null}
                  </Pressable>
                </View>
              );
            })}
          </View>

          {/* Footer Actions */}
          <View style={styles.footerRow}>
            {onClear && selectedDate ? (
              <Pressable
                onPress={() => {
                  onClear();
                  onClose();
                }}
                style={({ pressed }) => [styles.ghostBtn, pressed && { opacity: 0.75 }]}
              >
                <Text style={styles.ghostBtnText}>Clear</Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => {
                const target = effectiveMin > todayDate ? effectiveMin : todayDate;
                onSelect(target);
                onClose();
              }}
              style={({ pressed }) => [styles.todayChipBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.todayChipText}>
                {effectiveMin > todayDate
                  ? `Use ${formatShortDisplayDate(effectiveMin)}`
                  : "Select Today"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                onSelect(highlightedIso);
                onClose();
              }}
              style={({ pressed }) => [styles.confirmBtn, pressed && { opacity: 0.88 }]}
            >
              <Text style={styles.confirmBtnText}>Apply</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(37, 33, 45, 0.38)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: homeTheme.colors.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: homeTheme.colors.BORDER,
    alignSelf: "center",
    marginBottom: 12,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 15,
    lineHeight: 19,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  subtitle: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: homeTheme.fonts.regular,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    alignItems: "center",
    justifyContent: "center",
  },
  monthBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: homeTheme.colors.SOFT_BACKGROUND,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 12,
  },
  navArrowBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: homeTheme.colors.WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  navArrowDisabled: {
    backgroundColor: "transparent",
  },
  monthTitle: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  weekRow: {
    flexDirection: "row",
    marginBottom: 6,
  },
  weekLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    lineHeight: 14,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    height: 6 * 44,
  },
  cellSlot: {
    width: "14.2857%",
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: 1,
  },
  cellInRange: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  dayToday: {
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    borderWidth: 1,
    borderColor: "rgba(104, 69, 184, 0.35)",
  },
  daySelected: {
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
  },
  dayText: {
    fontSize: 13,
    lineHeight: 16,
    fontFamily: homeTheme.fonts.medium,
    fontWeight: "500",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  dayTextDisabled: {
    color: "#C8C3D0",
  },
  dayTextToday: {
    color: homeTheme.colors.PRIMARY_PURPLE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },
  dayTextSelected: {
    color: homeTheme.colors.WHITE,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    marginTop: 1,
  },
  todayDotSelected: {
    backgroundColor: homeTheme.colors.WHITE,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: homeTheme.colors.BORDER,
  },
  ghostBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostBtnText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  todayChipBtn: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  todayChipText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  confirmBtn: {
    height: 40,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmBtnText: {
    fontSize: 12.5,
    fontFamily: homeTheme.fonts.semibold,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
});
