import { Star, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { rpc } from "@/src/services/api";
import { homeTheme } from "@/src/theme";

const RATING_LABELS: Record<number, string> = {
  1: "Needs improvement",
  2: "Fair experience",
  3: "Good Yatra",
  4: "Very good experience",
  5: "Wonderful experience",
};

type Props = {
  visible: boolean;
  yatraId: string | null;
  yatraName?: string | null;
  organiserName?: string | null;
  initialRating?: number;
  initialBody?: string | null;
  isEditing?: boolean;
  onClose: () => void;
  onSubmitted?: () => void | Promise<void>;
};

/**
 * Bottom sheet popup allowing a traveller to select a 1–5 star rating,
 * optionally add a comment, and submit a Yatra review without leaving the screen.
 */
export function ReviewSheetModal({
  visible,
  yatraId,
  yatraName,
  organiserName,
  initialRating = 5,
  initialBody = "",
  isEditing = false,
  onClose,
  onSubmitted,
}: Props) {
  const insets = useSafeAreaInsets();
  const [rating, setRating] = useState(initialRating || 5);
  const [body, setBody] = useState(initialBody ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setRating(initialRating >= 1 && initialRating <= 5 ? initialRating : 5);
    setBody(initialBody ?? "");
    setError(null);
    setSubmitting(false);
  }, [visible, yatraId, initialRating, initialBody]);

  async function handleSubmit() {
    if (!yatraId || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await rpc("submit_review", {
        p_yatra_id: yatraId,
        p_rating: rating,
        p_body: body.trim(),
      });
      await onSubmitted?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your review.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => {
        if (!submitting) onClose();
      }}
    >
      <KeyboardAvoidingView
        style={s.kav}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={s.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!submitting) onClose();
            }}
          />

          <View
            style={[
              s.sheet,
              { paddingBottom: Math.max(insets.bottom, 16) + 8 },
            ]}
          >
            <View style={s.handle} />

            <View style={s.headerRow}>
              <View style={s.headerCopy}>
                <Text style={s.title}>
                  {isEditing ? "Edit your review" : "Rate & review Yatra"}
                </Text>
                {yatraName ? (
                  <Text style={s.subtitle} numberOfLines={2}>
                    {yatraName}
                    {organiserName ? ` · ${organiserName}` : ""}
                  </Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => {
                  if (!submitting) onClose();
                }}
                hitSlop={10}
                style={({ pressed }) => [s.closeBtn, pressed && { opacity: 0.72 }]}
                accessibilityRole="button"
                accessibilityLabel="Close review sheet"
              >
                <X size={17} strokeWidth={2.2} color={homeTheme.colors.DEEP_PURPLE} />
              </Pressable>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              bounces={false}
              contentContainerStyle={s.scrollBody}
            >
              <View style={s.starsCard}>
                <Text style={s.fieldLabel}>Your rating</Text>
                <View style={s.starsRow}>
                  {[1, 2, 3, 4, 5].map((value) => {
                    const active = value <= rating;
                    return (
                      <Pressable
                        key={value}
                        onPress={() => setRating(value)}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel={`Rate ${value} out of 5 stars`}
                        accessibilityState={{ selected: value === rating }}
                        style={({ pressed }) => [
                          s.starBtn,
                          active && s.starBtnActive,
                          pressed && { transform: [{ scale: 0.94 }] },
                        ]}
                      >
                        <Star
                          size={24}
                          strokeWidth={1.9}
                          color={
                            active
                              ? homeTheme.colors.PRIMARY_PURPLE
                              : homeTheme.colors.SECONDARY_TEXT
                          }
                          fill={
                            active ? homeTheme.colors.PRIMARY_PURPLE : "transparent"
                          }
                        />
                      </Pressable>
                    );
                  })}
                </View>
                <View style={s.ratingCaptionRow}>
                  <Text style={s.ratingCaption}>{RATING_LABELS[rating]}</Text>
                  <View style={s.ratingBadge}>
                    <Text style={s.ratingBadgeText}>{rating}/5</Text>
                  </View>
                </View>
              </View>

              <View style={s.commentBlock}>
                <Text style={s.fieldLabel}>
                  Comment <Text style={s.optionalTag}>(optional)</Text>
                </Text>
                <TextInput
                  value={body}
                  onChangeText={setBody}
                  placeholder="Share how the travel, stay, food, and darshan experience felt…"
                  placeholderTextColor={homeTheme.colors.SECONDARY_TEXT}
                  multiline
                  maxLength={800}
                  textAlignVertical="top"
                  editable={!submitting}
                  style={s.input}
                />
              </View>

              {error ? (
                <View style={s.errorBox}>
                  <Text style={s.errorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                onPress={() => void handleSubmit()}
                disabled={submitting || !yatraId}
                style={({ pressed }) => [
                  s.submitBtn,
                  (submitting || !yatraId) && { opacity: 0.65 },
                  pressed && !submitting && { opacity: 0.9 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={isEditing ? "Update review" : "Submit review"}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color={homeTheme.colors.WHITE} />
                ) : (
                  <Text style={s.submitText}>
                    {isEditing ? "Update review" : "Submit review"}
                  </Text>
                )}
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  kav: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(31, 22, 54, 0.42)",
  },
  sheet: {
    backgroundColor: homeTheme.colors.WHITE,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: "86%",
    borderTopWidth: 1,
    borderColor: homeTheme.colors.BORDER,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#DCD5EA",
    alignSelf: "center",
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 14,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    fontFamily: homeTheme.fonts.bold,
    fontSize: 18,
    lineHeight: 23,
    fontWeight: "700",
    color: homeTheme.colors.DEEP_PURPLE,
  },
  subtitle: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollBody: {
    gap: 14,
    paddingBottom: 6,
  },
  starsCard: {
    backgroundColor: "#FAF8FE",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E8E0F6",
    padding: 14,
    gap: 11,
  },
  fieldLabel: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 13,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  optionalTag: {
    fontFamily: homeTheme.fonts.regular,
    fontSize: 12,
    fontWeight: "400",
    color: homeTheme.colors.SECONDARY_TEXT,
  },
  starsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  starBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: homeTheme.colors.WHITE,
    alignItems: "center",
    justifyContent: "center",
  },
  starBtnActive: {
    borderColor: "#D6C5F5",
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  ratingCaptionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  ratingCaption: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12.5,
    color: homeTheme.colors.DEEP_PURPLE,
  },
  ratingBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: homeTheme.colors.LIGHT_LAVENDER,
  },
  ratingBadgeText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 11.5,
    fontWeight: "600",
    color: homeTheme.colors.PRIMARY_PURPLE,
  },
  commentBlock: {
    gap: 7,
  },
  input: {
    minHeight: 96,
    maxHeight: 160,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: homeTheme.colors.BORDER,
    backgroundColor: "#FAF9FD",
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: homeTheme.fonts.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: homeTheme.colors.PRIMARY_TEXT,
  },
  errorBox: {
    borderRadius: 12,
    backgroundColor: "#FDF2F2",
    borderWidth: 1,
    borderColor: "#F5C6C6",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontFamily: homeTheme.fonts.medium,
    fontSize: 12.5,
    color: "#B42318",
  },
  submitBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: homeTheme.colors.PRIMARY_PURPLE,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  submitText: {
    fontFamily: homeTheme.fonts.semibold,
    fontSize: 14.5,
    fontWeight: "600",
    color: homeTheme.colors.WHITE,
  },
});
