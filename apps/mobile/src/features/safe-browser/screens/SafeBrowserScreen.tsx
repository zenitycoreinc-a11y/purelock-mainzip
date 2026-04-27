import React, { useState, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Animated as RNAnimated,
  useWindowDimensions,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/theme/useColors";
import { useApp } from "@/state/AppContext";
import {
  BLOCKED_DOMAINS,
  BLOCKED_KEYWORDS,
  buildSafeSearchUrl,
  isDomainBlocked,
  isKeywordBlocked,
} from "@/services/filter";
import palette from "@/theme/palette";
import { ShieldIntervention } from "@/components/ShieldIntervention";

interface Page {
  title: string;
  url: string;
  blocked: boolean;
  reason?: string;
}

const SAFE_SITES = [
  { title: "Wikipedia", url: "https://en.wikipedia.org", icon: "book" as const },
  { title: "BBC News", url: "https://bbc.com", icon: "radio" as const },
  { title: "Khan Academy", url: "https://khanacademy.org", icon: "award" as const },
  { title: "GitHub", url: "https://github.com", icon: "code" as const },
  { title: "YouTube", url: "https://youtube.com", icon: "play-circle" as const },
  { title: "Google", url: "https://google.com", icon: "search" as const },
];

export default function SafeBrowserScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompactPhone = width <= 370;
  const { settings, logBlockEvent } = useApp();

  const [query, setQuery] = useState("");
  const [currentPage, setCurrentPage] = useState<Page | null>(null);
  const [history, setHistory] = useState<Page[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [blockedWarning, setBlockedWarning] = useState<string | null>(null);
  const [interventionKeyword, setInterventionKeyword] = useState<string | null>(null);
  const inputRef = useRef<TextInput>(null);
  const warningOpacity = useRef(new RNAnimated.Value(0)).current;
  const warningTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showWarning = useCallback((msg: string) => {
    setBlockedWarning(msg);
    RNAnimated.sequence([
      RNAnimated.timing(warningOpacity, { toValue: 1, duration: 120, useNativeDriver: true }),
      RNAnimated.delay(2800),
      RNAnimated.timing(warningOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => setBlockedWarning(null));
  }, []);

  const handleTextChange = useCallback((text: string) => {
    setQuery(text);

    if (!settings.keywordFiltering || !text.trim()) return;

    const result = isKeywordBlocked(text);
    if (result.blocked) {
      setQuery("");
      inputRef.current?.blur();
      setInterventionKeyword(result.matchedKeyword || "Restricted term");
      logBlockEvent("search", text.trim(), `Live intercept: "${result.matchedKeyword}"`);
    }
  }, [settings.keywordFiltering, logBlockEvent]);

  const navigate = async (input: string) => {
    if (!input.trim()) return;
    inputRef.current?.blur();

    let url = input.trim();
    const isSearch = !url.match(/^https?:\/\//) && (!url.includes(".") || url.includes(" "));

    if (isSearch) {
      const keywordResult = isKeywordBlocked(url);
      if (settings.keywordFiltering && keywordResult.blocked) {
        if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        await logBlockEvent("search", url, `Keyword blocked: "${keywordResult.matchedKeyword}"`);
        setCurrentPage({
          title: "Search Blocked",
          url,
          blocked: true,
          reason: `"${keywordResult.matchedKeyword}" is a restricted search term.`,
        });
        setQuery("");
        return;
      }
      url = buildSafeSearchUrl(url);
    } else {
      if (!url.startsWith("http")) url = "https://" + url;
      const domain = url.replace(/^https?:\/\//, "").split("/")[0];
      const domainResult = isDomainBlocked(domain);
      if (settings.dnsBlocking && domainResult) {
        if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        await logBlockEvent("website", domain, "Domain is on the blocked list");
        setCurrentPage({
          title: "Site Blocked",
          url: domain,
          blocked: true,
          reason: `${domain} is on the blocked domain list.`,
        });
        setQuery(domain);
        return;
      }
    }

    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const trimmedInput = input.trim();
    const displayTitle = isSearch ? `Search: ${trimmedInput}` : url.replace(/^https?:\/\//, "");
    const page: Page = { title: displayTitle, url, blocked: false };
    const newHistory = [...history.slice(0, historyIndex + 1), page];
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
    setCurrentPage(page);
    setQuery(trimmedInput);
  };

  const goBack = () => {
    if (historyIndex > 0) {
      const idx = historyIndex - 1;
      setHistoryIndex(idx);
      const page = history[idx];
      setCurrentPage(page);
      setQuery(page.blocked ? "" : page.title.replace("Search: ", ""));
    }
  };

  const goForward = () => {
    if (historyIndex < history.length - 1) {
      const idx = historyIndex + 1;
      setHistoryIndex(idx);
      const page = history[idx];
      setCurrentPage(page);
      setQuery(page.blocked ? "" : page.title.replace("Search: ", ""));
    }
  };

  const goHome = () => {
    setCurrentPage(null);
    setQuery("");
    setHistory([]);
    setHistoryIndex(-1);
  };

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ShieldIntervention
        visible={!!interventionKeyword}
        keyword={interventionKeyword || ""}
        onDismiss={() => setInterventionKeyword(null)}
      />
      <View style={[styles.addressBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Feather name="lock" size={14} color={colors.success} />
        <TextInput
          ref={inputRef}
          style={[styles.addressInput, { color: colors.foreground }]}
          value={query}
          onChangeText={handleTextChange}
          onSubmitEditing={() => navigate(query)}
          placeholder="Search or type a URL"
          placeholderTextColor={colors.mutedForeground}
          returnKeyType="go"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => { setQuery(""); inputRef.current?.focus(); }}>
            <Feather name="x" size={16} color={colors.mutedForeground} />
          </TouchableOpacity>
        )}
        <TouchableOpacity onPress={() => navigate(query)}>
          <Feather name="arrow-right" size={16} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.badgeRow}>
        <View style={[styles.safeBadge, { backgroundColor: colors.success + "15", borderColor: colors.success + "40" }]}>
          <Feather name="shield" size={11} color={colors.success} />
          <Text style={[styles.safeBadgeText, { color: colors.success }]}>Safe Search ON</Text>
        </View>
        <View style={[styles.safeBadge, { backgroundColor: palette.purple + "15", borderColor: palette.purple + "40" }]}>
          <Feather name="filter" size={11} color={palette.purple} />
          <Text style={[styles.safeBadgeText, { color: palette.purple }]}>Filter Active</Text>
        </View>
      </View>

      {blockedWarning && (
        <RNAnimated.View
          style={[
            styles.warningBanner,
            { backgroundColor: colors.destructive, opacity: warningOpacity },
          ]}
        >
          <Feather name="alert-triangle" size={15} color={palette.white} />
          <Text style={[styles.warningText, { color: palette.white }]}>
            {blockedWarning}
          </Text>
        </RNAnimated.View>
      )}

      <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}>
        {!currentPage ? (
          <View style={styles.homeContainer}>
            <View style={[styles.homeHero, { backgroundColor: colors.primary + "10", borderColor: colors.border, borderWidth: 1 }]}>
              <View style={[styles.heroIconWrap, { backgroundColor: colors.primary + "18" }]}>
                <Feather name="shield" size={36} color={colors.primary} />
              </View>
              <Text style={[styles.homeTitle, { color: colors.foreground }]}>Safe Browser</Text>
              <Text style={[styles.homeSubtitle, { color: colors.mutedForeground }]}>
                {settings.keywordFiltering
                  ? "Explicit keywords are blocked in real-time as you type."
                  : "Enable keyword filtering in Settings for full protection."}
              </Text>
              <View style={styles.statsRow}>
                <View style={[styles.statPill, { backgroundColor: colors.success + "12", borderColor: colors.success + "30" }]}>
                  <Feather name="slash" size={11} color={colors.success} />
                  <Text style={[styles.statPillText, { color: colors.success }]}>
                    {BLOCKED_DOMAINS_COUNT}+ domains blocked
                  </Text>
                </View>
                <View style={[styles.statPill, { backgroundColor: palette.purple + "12", borderColor: palette.purple + "30" }]}>
                  <Feather name="slash" size={11} color={palette.purple} />
                  <Text style={[styles.statPillText, { color: palette.purple }]}>
                    {BLOCKED_KEYWORDS_COUNT}+ keywords blocked
                  </Text>
                </View>
              </View>
            </View>

            <Text style={[styles.quickTitle, { color: colors.mutedForeground }]}>QUICK ACCESS</Text>
            {SAFE_SITES.map(site => (
              <TouchableOpacity
                key={site.url}
                style={[styles.siteRow, { backgroundColor: colors.card, borderColor: colors.border }]}
                onPress={() => { setQuery(site.url); navigate(site.url); }}
                activeOpacity={0.7}
              >
                <View style={[styles.siteIcon, { backgroundColor: colors.primary + "15" }]}>
                  <Feather name={site.icon} size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.siteName, { color: colors.foreground }]}>{site.title}</Text>
                  <Text style={[styles.siteUrl, { color: colors.mutedForeground }]}>{site.url}</Text>
                </View>
                <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
              </TouchableOpacity>
            ))}
          </View>
        ) : currentPage.blocked ? (
          <View style={styles.blockedContainer}>
            <View style={[styles.blockedCard, { backgroundColor: colors.destructive + "10", borderColor: colors.destructive + "30" }]}>
              <View style={[styles.blockedIconWrap, { backgroundColor: colors.destructive + "18" }]}>
                <Feather name="shield-off" size={44} color={colors.destructive} />
              </View>
              <Text style={[styles.blockedTitle, { color: colors.destructive }]}>Content Blocked</Text>
              <Text style={[styles.blockedReason, { color: colors.mutedForeground }]}>
                {currentPage.reason}
              </Text>
              <View style={[styles.blockedInfoBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Feather name="info" size={14} color={colors.mutedForeground} />
                <Text style={[styles.blockedInfoText, { color: colors.mutedForeground }]}>
                  This block has been logged in your Statistics.
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.blockedBtn, { backgroundColor: colors.primary }]}
                onPress={goHome}
              >
                <Feather name="home" size={16} color={palette.white} />
                <Text style={[styles.blockedBtnText, { color: palette.white }]}>Go Home</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.pageContainer}>
            <View style={[styles.pageCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={[styles.pageIconWrap, { backgroundColor: colors.primary + "15" }]}>
                <Feather name="external-link" size={28} color={colors.primary} />
              </View>
              <Text style={[styles.pageTitle, { color: colors.foreground }]}>
                {currentPage.title}
              </Text>
              <View style={[styles.pageUrlBox, { backgroundColor: colors.secondary, borderColor: colors.border }]}>
                <Feather name="lock" size={12} color={colors.success} />
                <Text style={[styles.pageUrl, { color: colors.mutedForeground }]} numberOfLines={2}>
                  {currentPage.url}
                </Text>
              </View>
              <Text style={[styles.pageNote, { color: colors.mutedForeground }]}>
                External pages open in your system browser. Filtering remains active for all searches made here.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>

      <View
        style={[
          styles.navBar,
          isCompactPhone ? styles.navBarCompact : null,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            paddingBottom: insets.bottom + 8,
          },
        ]}
      >
        <TouchableOpacity style={styles.navBtn} onPress={goBack} disabled={!canGoBack}>
          <Feather name="chevron-left" size={22} color={canGoBack ? colors.foreground : colors.border} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.navBtn} onPress={goForward} disabled={!canGoForward}>
          <Feather name="chevron-right" size={22} color={canGoForward ? colors.foreground : colors.border} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.navBtn} onPress={goHome}>
          <Feather name="home" size={22} color={colors.foreground} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.navBtn}
          onPress={() => currentPage && !currentPage.blocked && navigate(currentPage.url)}
        >
          <Feather name="refresh-cw" size={20} color={colors.foreground} />
        </TouchableOpacity>
        {isCompactPhone ? (
          <View
            style={[
              styles.navBadgeCompact,
              {
                backgroundColor: colors.success + "15",
                borderColor: colors.success + "30",
              },
            ]}
          >
            <Feather name="shield" size={14} color={colors.success} />
          </View>
        ) : (
          <View
            style={[
              styles.navBadge,
              {
                backgroundColor: colors.success + "15",
                borderColor: colors.success + "30",
              },
            ]}
          >
            <Feather name="shield" size={14} color={colors.success} />
            <Text style={[styles.navBadgeText, { color: colors.success }]}>Protected</Text>
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const BLOCKED_DOMAINS_COUNT = BLOCKED_DOMAINS.length;
const BLOCKED_KEYWORDS_COUNT = BLOCKED_KEYWORDS.length;

const styles = StyleSheet.create({
  container: { flex: 1 },
  addressBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  addressInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  badgeRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginBottom: 4,
  },
  safeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },
  safeBadgeText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  warningBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginHorizontal: 12,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  warningText: { fontSize: 13, fontFamily: "Inter_600SemiBold", flex: 1 },
  content: { flex: 1 },
  homeContainer: { padding: 16, gap: 10 },
  homeHero: {
    alignItems: "center",
    padding: 24,
    borderRadius: 20,
    gap: 10,
    marginBottom: 6,
  },
  heroIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  homeTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  homeSubtitle: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 19 },
  statsRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  statPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  statPillText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  quickTitle: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 0.8 },
  siteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  siteIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  siteName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  siteUrl: { fontSize: 12, fontFamily: "Inter_400Regular" },
  blockedContainer: { flex: 1, padding: 24, justifyContent: "center" },
  blockedCard: {
    alignItems: "center",
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
    gap: 14,
  },
  blockedIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  blockedTitle: { fontSize: 22, fontFamily: "Inter_700Bold" },
  blockedReason: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 20 },
  blockedInfoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  blockedInfoText: { fontSize: 12, fontFamily: "Inter_400Regular", flex: 1 },
  blockedBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 4,
  },
  blockedBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  pageContainer: { flex: 1, padding: 24, justifyContent: "center" },
  pageCard: {
    alignItems: "center",
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
    gap: 14,
  },
  pageIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  pageTitle: { fontSize: 17, fontFamily: "Inter_600SemiBold", textAlign: "center" },
  pageUrlBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignSelf: "stretch",
  },
  pageUrl: { fontSize: 11, fontFamily: "Inter_400Regular", flex: 1 },
  pageNote: { fontSize: 13, fontFamily: "Inter_400Regular", textAlign: "center", lineHeight: 19 },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  navBarCompact: {
    paddingHorizontal: 4,
  },
  navBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
  },
  navBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    marginLeft: 4,
  },
  navBadgeCompact: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
  navBadgeText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
});
