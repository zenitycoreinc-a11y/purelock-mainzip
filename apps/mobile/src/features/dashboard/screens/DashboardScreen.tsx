import React, { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AnimatedNumber } from "@/components/AnimatedNumber";
import { ShieldToggle } from "@/components/ShieldToggle";
import { useApp } from "@/state/AppContext";
import { formatPauseCountdown } from "@/services/protection";
import palette from "@/theme/palette";
import { useColors } from "@/theme/useColors";

interface StatCardProps {
  label: string;
  value: number;
  icon: keyof typeof Feather.glyphMap;
  color: string;
  accentLabel: string;
}

interface LayerBadgeProps {
  label: string;
  active: boolean;
  icon: keyof typeof Feather.glyphMap;
}

interface QuickAction {
  label: string;
  description: string;
  icon: keyof typeof Feather.glyphMap;
  color: string;
  route: string;
}

const QUICK_ACTIONS: QuickAction[] = [
  {
    label: "Statistics",
    description: "Daily report",
    icon: "bar-chart-2",
    color: palette.teal,
    route: "/(tabs)/statistics",
  },
  {
    label: "Safe Browser",
    description: "Protected browsing",
    icon: "compass",
    color: palette.indigo,
    route: "/(tabs)/browser",
  },
  {
    label: "Focus Mode",
    description: "Lock in a session",
    icon: "clock",
    color: palette.amber,
    route: "/(tabs)/focus",
  },
  {
    label: "Partner",
    description: "Accountability link",
    icon: "users",
    color: palette.rose,
    route: "/(tabs)/accountability",
  },
];

function StatCard({ label, value, icon, color, accentLabel }: StatCardProps) {
  const colors = useColors();

  return (
    <View
      style={[
        styles.statCard,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={[styles.statIcon, { backgroundColor: color + "18" }]}>
        <Feather name={icon} size={18} color={color} />
      </View>
      <Text style={[styles.statAccent, { color }]}>{accentLabel}</Text>
      <AnimatedNumber
        value={value}
        style={[styles.statValue, { color: colors.foreground }]}
      />
      <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
        {label}
      </Text>
    </View>
  );
}

function LayerBadge({ label, active, icon }: LayerBadgeProps) {
  const colors = useColors();

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: active ? colors.success + "15" : colors.card,
          borderColor: active ? colors.success + "45" : colors.border,
        },
      ]}
    >
      <Feather
        name={icon}
        size={14}
        color={active ? colors.success : colors.mutedForeground}
      />
      <Text
        style={[
          styles.badgeText,
          { color: active ? colors.success : colors.mutedForeground },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export default function DashboardScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    settings,
    stats,
    stopProtection,
    refreshStats,
    protectionActive,
    focus,
    cancelStopProtection,
    startStopProtection,
  } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const [countdown, setCountdown] = useState("");

  useEffect(() => {
    if (!stopProtection.active) {
      setCountdown("");
      return;
    }

    const updateCountdown = () => {
      setCountdown(formatPauseCountdown(stopProtection.startedAt));
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);

    return () => clearInterval(interval);
  }, [stopProtection.active, stopProtection.startedAt]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshStats();
    setRefreshing(false);

    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const handleToggleShield = async () => {
    if (focus.active) {
      if (Platform.OS !== "web") {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
      Alert.alert(
        "Focus Mode Active",
        "The shield cannot be disabled during a Focus Session. End the session first.",
        [{ text: "Understood" }]
      );
      return;
    }

    if (!protectionActive) {
      // Resume protection
      if (Platform.OS !== "web") {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      await cancelStopProtection();
    } else {
      // Trigger pause flow
      Alert.alert(
        "Pause Protection?",
        "Shield will be disabled for 24 hours. Are you sure?",
        [
          { text: "Stay Protected", style: "cancel" },
          {
            text: "Pause Shield",
            style: "destructive",
            onPress: async () => {
              if (Platform.OS !== "web") {
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              }
              await startStopProtection("Paused from Dashboard");
            },
          },
        ]
      );
    }
  };

  const isActive = protectionActive;
  const statusColor = isActive ? colors.success : colors.destructive;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: insets.bottom + 112, gap: 22 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.statusSection}>
        <ShieldToggle
          isActive={isActive}
          onPress={handleToggleShield}
          countdown={countdown}
        />
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
          TODAY&apos;S REPORT
        </Text>
        <View style={styles.statsGrid}>
          <StatCard
            label="Sites Blocked"
            value={stats.blockedWebsites}
            icon="globe"
            color={palette.teal}
            accentLabel="Domain blocks"
          />
          <StatCard
            label="Searches Filtered"
            value={stats.blockedSearches}
            icon="search"
            color={palette.purple}
            accentLabel="Search guard"
          />
          <StatCard
            label="Images Filtered"
            value={stats.filteredImages}
            icon="eye-off"
            color={palette.rose}
            accentLabel="Visual scan"
          />
          <StatCard
            label="Apps Blocked"
            value={stats.blockedApps}
            icon="smartphone"
            color={palette.amber}
            accentLabel="App controls"
          />
        </View>
      </View>

      <View
        style={[
          styles.streakCard,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
      >
        <View style={styles.streakContent}>
          <View style={[styles.streakIconWrap, { backgroundColor: colors.accent }]}>
            <Feather
              name="award"
              size={22}
              color={colors.primary}
            />
          </View>
          <View style={styles.streakText}>
            <Text style={[styles.streakTitle, { color: colors.foreground }]}>
              {stats.currentStreak ?? 1} day streak
            </Text>
            <Text style={[styles.streakSub, { color: colors.mutedForeground }]}>
              Consistency matters more than intensity. Keep the shield quiet and on.
            </Text>
          </View>
          <View style={[styles.streakBadge, { backgroundColor: colors.secondary }]}>
            <Text style={[styles.streakBadgeText, { color: colors.foreground }]}>
              Steady
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
          PROTECTION LAYERS
        </Text>
        <View style={styles.badgesRow}>
          <LayerBadge
            label="DNS Blocking"
            active={settings.dnsBlocking && isActive}
            icon="shield"
          />
          <LayerBadge
            label="Keywords"
            active={settings.keywordFiltering && isActive}
            icon="filter"
          />
          <LayerBadge
            label="Image AI"
            active={settings.imageDetection && isActive}
            icon="eye"
          />
          <LayerBadge
            label="App Guard"
            active={settings.appBlocking && isActive}
            icon="smartphone"
          />
          <LayerBadge
            label="Safe Browser"
            active={settings.safeBrowser && isActive}
            icon="compass"
          />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
          QUICK ACTIONS
        </Text>
        <View style={styles.actionsGrid}>
          {QUICK_ACTIONS.map((action) => (
            <Pressable
              key={action.label}
              style={[
                styles.actionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
              onPress={() => {
                if (Platform.OS !== "web") {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }
                router.push(action.route as never);
              }}
              android_ripple={{ color: colors.secondary }}
            >
              <View
                style={[
                  styles.actionIcon,
                  { backgroundColor: action.color + "18" },
                ]}
              >
                <Feather
                  name={action.icon}
                  size={22}
                  color={action.color}
                />
              </View>
              <View style={styles.actionCopy}>
                <Text style={[styles.actionLabel, { color: colors.foreground }]}>
                  {action.label}
                </Text>
                <Text style={[styles.actionDesc, { color: colors.mutedForeground }]}>
                  {action.description}
                </Text>
              </View>
              <Feather
                name="arrow-up-right"
                size={18}
                color={colors.mutedForeground}
              />
            </Pressable>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  statusSection: { paddingHorizontal: 16, paddingTop: 8 },
  section: { paddingHorizontal: 16, marginBottom: 20 },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1,
    marginBottom: 12,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statCard: {
    width: "47.2%",
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  statAccent: { fontSize: 11, fontFamily: "Inter_600SemiBold", marginTop: 2 },
  statValue: { fontSize: 32, fontFamily: "Inter_700Bold" },
  statLabel: { fontSize: 12, fontFamily: "Inter_500Medium" },
  streakCard: {
    marginHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    overflow: "hidden",
  },
  streakContent: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 18,
  },
  streakIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  streakText: { flex: 1, gap: 4 },
  streakTitle: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  streakSub: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 19,
  },
  streakBadge: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  streakBadgeText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  badgesRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
  },
  badgeText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  actionsGrid: { gap: 10 },
  actionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  actionCopy: { flex: 1, gap: 3 },
  actionLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  actionDesc: { fontSize: 12, fontFamily: "Inter_400Regular" },
});
