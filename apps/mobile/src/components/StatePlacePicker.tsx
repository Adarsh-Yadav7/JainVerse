import {
  buildDisambiguatedSubtitle,
  formatPlaceDisplay,
  INDIAN_STATES_AND_UTS,
  matchesSelectedState,
  normalizeIndianState,
  type LocationFieldKind,
  type PlaceSuggestion,
  type SelectedLocation,
} from "@jain-yatra/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { searchIndianPlaces } from "@/src/services/locations";
import { colors } from "@/src/theme";

type Props = {
  label: string;
  kind: LocationFieldKind;
  selectedState: string | null;
  selectedPlace: SelectedLocation | null;
  onChangeState: (nextState: string | null) => void;
  onChangePlace: (nextPlace: SelectedLocation | null) => void;
  placePlaceholder?: string;
  allowClear?: boolean;
};

export function StatePlacePicker({
  label,
  kind,
  selectedState,
  selectedPlace,
  onChangeState,
  onChangePlace,
  placePlaceholder,
  allowClear = false,
}: Props) {
  const [stateModalOpen, setStateModalOpen] = useState(false);
  const [stateSearch, setStateSearch] = useState("");
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [attribution, setAttribution] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  const [editingPlace, setEditingPlace] = useState(false);
  const requestSeqRef = useRef(0);

  const canonicalState = useMemo(() => normalizeIndianState(selectedState), [selectedState]);

  const filteredStates = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    if (!q) return INDIAN_STATES_AND_UTS;
    return INDIAN_STATES_AND_UTS.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.aliases.some((a) => a.toLowerCase().includes(q)),
    );
  }, [stateSearch]);

  // Clear suggestions and abort active lookups whenever editing stops or query is blank.
  useEffect(() => {
    const trimmed = query.trim();
    if (!canonicalState || !trimmed) {
      requestSeqRef.current += 1;
      setSuggestions([]);
      setFetchError(null);
      setLoading(false);
      return;
    }

    const seq = ++requestSeqRef.current;
    const controller = new AbortController();
    setLoading(true);
    setFetchError(null);

    const timer = setTimeout(() => {
      void (async () => {
        try {
          const result = await searchIndianPlaces({
            state: canonicalState,
            query: trimmed,
            kind,
            signal: controller.signal,
          });
          if (requestSeqRef.current !== seq || controller.signal.aborted) return;
          setSuggestions(result.suggestions);
          setAttribution(result.attribution);
        } catch (err) {
          if (requestSeqRef.current !== seq || controller.signal.aborted) return;
          setSuggestions([]);
          setFetchError(err instanceof Error ? err.message : "Could not load place suggestions.");
        } finally {
          if (requestSeqRef.current === seq && !controller.signal.aborted) {
            setLoading(false);
          }
        }
      })();
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [canonicalState, kind, query, retryToken]);

  function handleSelectState(nextState: string) {
    setStateModalOpen(false);
    setStateSearch("");
    setQuery("");
    setSuggestions([]);
    setFetchError(null);
    setEditingPlace(false);
    onChangeState(nextState);
    if (selectedPlace && !matchesSelectedState(selectedPlace.state, nextState)) {
      onChangePlace(null);
    }
  }

  function handleSelectSuggestion(item: PlaceSuggestion) {
    requestSeqRef.current += 1;
    setQuery("");
    setSuggestions([]);
    setFetchError(null);
    setEditingPlace(false);
    onChangePlace({
      id: null,
      name: item.name,
      state: item.state,
      country: item.country,
      formattedAddress: item.formattedAddress,
      provider: item.provider,
      providerPlaceId: item.providerPlaceId,
      latitude: item.latitude,
      longitude: item.longitude,
      isLegacy: false,
    });
  }

  function handleQueryChange(nextText: string) {
    setQuery(nextText);
    if (!editingPlace) setEditingPlace(true);
    // Ensure a typed unverified string never impersonates a previously verified selection.
    if (selectedPlace) {
      onChangePlace(null);
    }
  }

  function handleClearAll() {
    requestSeqRef.current += 1;
    setQuery("");
    setSuggestions([]);
    setFetchError(null);
    setEditingPlace(false);
    onChangePlace(null);
    if (allowClear) {
      onChangeState(null);
    }
  }

  const showSelectedSummary = Boolean(selectedPlace && !editingPlace);
  const showSearchInput = !showSelectedSummary;

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>{label}</Text>
        {(selectedPlace || (allowClear && canonicalState)) ? (
          <Pressable onPress={handleClearAll} hitSlop={8}>
            <Text style={styles.clearLink}>{allowClear ? "Clear" : "Reset"}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.box}>
        <Text style={styles.stepLabel}>1. State / Union Territory</Text>
        <Pressable
          onPress={() => setStateModalOpen(true)}
          style={({ pressed }) => [styles.selectorBtn, pressed && styles.selectorBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel={`Select state for ${label}`}
        >
          <Text style={canonicalState ? styles.selectorValue : styles.selectorPlaceholder}>
            {canonicalState ?? "Select Indian state or union territory"}
          </Text>
          <Text style={styles.chevron}>▾</Text>
        </Pressable>

        <Text style={[styles.stepLabel, { marginTop: 10 }]}>
          2. {kind === "destination" ? "Destination / Place" : "City / Town"}
        </Text>

        {showSelectedSummary && selectedPlace ? (
          <View style={styles.selectedCard}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.selectedTitle}>
                {selectedPlace.formattedAddress ||
                  formatPlaceDisplay({
                    name: selectedPlace.name,
                    state: selectedPlace.state,
                    country: selectedPlace.country,
                  })}
              </Text>
              <Text style={styles.selectedMeta}>
                {selectedPlace.isLegacy && !selectedPlace.state
                  ? "Existing saved location — select a state above to update"
                  : selectedPlace.providerPlaceId
                    ? "Verified location"
                    : "Saved location"}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                setEditingPlace(true);
                setQuery(selectedPlace.name);
              }}
              style={styles.changeBtn}
            >
              <Text style={styles.changeBtnText}>Change</Text>
            </Pressable>
          </View>
        ) : null}

        {showSearchInput ? (
          <View style={styles.searchBlock}>
            <TextInput
              value={query}
              onChangeText={handleQueryChange}
              editable={Boolean(canonicalState)}
              placeholder={
                canonicalState
                  ? placePlaceholder || `Type place name in ${canonicalState}...`
                  : "Select a state first"
              }
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              autoCapitalize="words"
              style={[styles.searchInput, !canonicalState && styles.searchInputDisabled]}
            />

            {!canonicalState ? (
              <Text style={styles.hintText}>
                Choose a state first, then type any city or town name to pick a suggestion.
              </Text>
            ) : null}

            {canonicalState && !query.trim() ? (
              <Text style={styles.hintText}>
                Start typing a city or town in {canonicalState} and tap a suggestion from the list.
              </Text>
            ) : null}

            {loading ? (
              <View style={styles.statusRow}>
                <ActivityIndicator size="small" color={colors.purple} />
                <Text style={styles.hintText}>Searching places in {canonicalState}…</Text>
              </View>
            ) : null}

            {fetchError ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{fetchError}</Text>
                <Pressable onPress={() => setRetryToken((n) => n + 1)}>
                  <Text style={styles.retryText}>Retry</Text>
                </Pressable>
              </View>
            ) : null}

            {!loading && !fetchError && canonicalState && query.trim().length > 0 && suggestions.length === 0 ? (
              <Text style={styles.hintText}>
                No matching places found in {canonicalState}. Check spelling or try a nearby town.
              </Text>
            ) : null}

            {suggestions.length > 0 ? (
              <View style={styles.dropdown}>
                {suggestions.map((item, idx) => {
                  const subtitle = buildDisambiguatedSubtitle(item);
                  return (
                    <Pressable
                      key={`${item.provider}:${item.providerPlaceId}:${idx}`}
                      onPress={() => handleSelectSuggestion(item)}
                      style={({ pressed }) => [
                        styles.suggestionRow,
                        idx > 0 && styles.suggestionBorder,
                        pressed && styles.suggestionPressed,
                      ]}
                    >
                      <Text style={styles.suggestionPrimary}>{item.formattedAddress}</Text>
                      {subtitle ? <Text style={styles.suggestionSecondary}>{subtitle}</Text> : null}
                    </Pressable>
                  );
                })}
                {attribution ? <Text style={styles.attribution}>{attribution}</Text> : null}
              </View>
            ) : attribution && canonicalState && query.trim().length > 0 ? (
              <Text style={styles.attribution}>{attribution}</Text>
            ) : null}
          </View>
        ) : null}
      </View>

      <Modal
        visible={stateModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setStateModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select State / UT</Text>
              <Pressable onPress={() => setStateModalOpen(false)} hitSlop={8}>
                <Text style={styles.modalClose}>Close</Text>
              </Pressable>
            </View>

            <TextInput
              value={stateSearch}
              onChangeText={setStateSearch}
              placeholder="Search Indian state or union territory..."
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              style={styles.modalSearch}
            />

            <ScrollView style={styles.modalList} keyboardShouldPersistTaps="handled">
              {filteredStates.length === 0 ? (
                <Text style={styles.emptyModal}>No Indian state or union territory matches "{stateSearch}".</Text>
              ) : (
                filteredStates.map((region) => {
                  const active = canonicalState === region.name;
                  return (
                    <Pressable
                      key={region.name}
                      onPress={() => handleSelectState(region.name)}
                      style={[styles.stateOption, active && styles.stateOptionActive]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.stateOptionText, active && styles.stateOptionTextActive]}>
                          {region.name}
                        </Text>
                      </View>
                      <Text style={[styles.stateKindBadge, active && styles.stateOptionTextActive]}>
                        {region.kind === "ut" ? "UT" : "State"}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  headerRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  label: { color: colors.ink, fontSize: 13, fontWeight: "700" },
  clearLink: { color: colors.purple, fontSize: 12, fontWeight: "700" },
  box: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    backgroundColor: colors.bgSoft,
    padding: 12,
  },
  stepLabel: { color: colors.muted, fontSize: 11, fontWeight: "700", marginBottom: 4, textTransform: "uppercase" },
  selectorBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  selectorBtnPressed: { backgroundColor: colors.purpleSoft },
  selectorValue: { color: colors.ink, fontSize: 15, fontWeight: "600", flex: 1 },
  selectorPlaceholder: { color: colors.muted, fontSize: 15, flex: 1 },
  chevron: { color: colors.muted, fontSize: 14, marginLeft: 8 },
  selectedCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.purple,
    backgroundColor: colors.purpleSoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectedTitle: { color: colors.ink, fontSize: 14, fontWeight: "700" },
  selectedMeta: { color: colors.purpleDark, fontSize: 11, fontWeight: "600" },
  changeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  changeBtnText: { color: colors.purple, fontSize: 12, fontWeight: "700" },
  searchBlock: { gap: 6 },
  searchInput: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.ink,
    fontSize: 15,
  },
  searchInputDisabled: {
    backgroundColor: colors.bg,
    color: colors.muted,
  },
  hintText: { color: colors.muted, fontSize: 12 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  errorBox: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  errorText: { color: colors.danger, fontSize: 12, flex: 1 },
  retryText: { color: colors.purple, fontSize: 12, fontWeight: "800" },
  dropdown: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  suggestionRow: { paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  suggestionBorder: { borderTopWidth: 1, borderTopColor: colors.line },
  suggestionPressed: { backgroundColor: colors.purpleSoft },
  suggestionPrimary: { color: colors.ink, fontSize: 14, fontWeight: "600" },
  suggestionSecondary: { color: colors.muted, fontSize: 12 },
  attribution: {
    color: colors.muted,
    fontSize: 11,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.bgSoft,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    maxHeight: "80%",
    gap: 10,
  },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  modalTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  modalClose: { color: colors.purple, fontSize: 14, fontWeight: "700" },
  modalSearch: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    backgroundColor: colors.bgSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.ink,
    fontSize: 15,
  },
  modalList: { maxHeight: 420 },
  emptyModal: { color: colors.muted, textAlign: "center", paddingVertical: 20, fontSize: 13 },
  stateOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  stateOptionActive: { backgroundColor: colors.purpleSoft },
  stateOptionText: { color: colors.ink, fontSize: 15, fontWeight: "500" },
  stateOptionTextActive: { color: colors.purpleDark, fontWeight: "700" },
  stateKindBadge: { color: colors.muted, fontSize: 11, fontWeight: "700" },
});

