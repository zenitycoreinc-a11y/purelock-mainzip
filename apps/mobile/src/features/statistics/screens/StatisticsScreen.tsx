import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  Platform,
  useWindowDimensions,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/theme/useColors";
import { useApp } from "@/state/AppContext";
import { BlockEvent } from "@/services/storage";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import palette from "@/theme/palette";

type Period = "today" | "week" | "month" | "all";

function timeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

const TYPE_CONFIG: Record<BlockEvent["type"], { icon: keyof typeof Feather.glyphMap; color: string; label: string }> = {
  website: { icon: "globe", color: palette.teal, label: "Website" },
  search: { icon: "shield", color: palette.purple, label: "Intent Guard" },
  image: { icon: "image", color: palette.rose, label: "Image" },
  app: { icon: "smartphone", color: palette.amber, label: "App" },
};

function EventItem({ item }: { item: BlockEvent }) {
  const colors = useColors();
  const config = TYPE_CONFIG[item.type];
  return (
    <View style={[styles.eventItem, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={[styles.eventIcon, { backgroundColor: config.color + "20" }]}>
        <Feather name={config.icon} size={16} color={config.color} />
      </View>
      <View style={styles.eventContent}>
        <Text style={[styles.eventItem_text, { color: colors.foreground }]} numberOfLines={1}>
          {item.item}
        </Text>
        <Text style={[styles.eventReason, { color: colors.mutedForeground }]} numberOfLines={1}>
          {item.reason}
        </Text>
      </View>
      <View style={styles.eventMeta}>
        <Text style={[styles.eventType, { color: config.color }]}>{config.label}</Text>
        <Text style={[styles.eventTime, { color: colors.mutedForeground }]}>{timeAgo(item.timestamp)}</Text>
      </View>
    </View>
  );
}

export default function StatisticsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompactPhone = width <= 370;
  const { stats, clearAllStats } = useApp();
  const [period, setPeriod] = useState<Period>("today");
  const [filterType, setFilterType] = useState<BlockEvent["type"] | "all">("all");

  const PERIODS: { key: Period; label: string }[] = [
    { key: "today", label: "Today" },
    { key: "week", label: "Week" },
    { key: "month", label: "Month" },
    { key: "all", label: "All Time" },
  ];

  const blockedCount = period === "today" ? stats.todayBlocked
    : period === "week" ? stats.weekBlocked
    : period === "month" ? stats.monthBlocked
    : stats.allTimeBlocked;

  const now = Date.now();
  const periodFilter = (e: BlockEvent) => {
    if (period === "today") return now - e.timestamp < 86400000;
    if (period === "week") return now - e.timestamp < 7 * 86400000;
    if (period === "month") return now - e.timestamp < 30 * 86400000;
    return true;
  };

  const filtered = stats.events
    .filter(periodFilter)
    .filter(e => filterType === "all" || e.type === filterType);

  const handleClear = () => {
    Alert.alert(
      "Clear Statistics",
      "This will delete all activity history. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            if (Platform.OS !== "web") await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            await clearAllStats();
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.periodRow, isCompactPhone ? styles.periodRowCompact : null]}>
        {PERIODS.map(p => (
          <TouchableOpacity
            key={p.key}
            style={[
              styles.periodBtn,
              isCompactPhone ? styles.periodBtnCompact : null,
              {
                backgroundColor: period === p.key ? colors.primary : colors.secondary,
              },
            ]}
            onPress={() => { setFilterType("all"); setPeriod(p.key); if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
          >
            <Text style={[styles.periodText, { color: period === p.key ? colors.primaryForeground : colors.mutedForeground }]}>
              {p.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={[styles.summaryRow, isCompactPhone ? styles.summaryRowCompact : null]}>
        <View style={[styles.totalCard, { backgroundColor: colors.primary + "15", borderColor: colors.primary + "40" }]}>
          <AnimatedNumber
            value={blockedCount}
            style={[styles.totalCount, { color: colors.primary }]}
          />
          <Text style={[styles.totalLabel, { color: colors.mutedForeground }]}>Items blocked</Text>
        </View>
        <View style={[styles.totalCard, { backgroundColor: palette.purple + "15", borderColor: palette.purple + "40" }]}>
          <AnimatedNumber
            value={stats.interventions || 0}
            style={[styles.totalCount, { color: palette.purple }]}
          />
          <Text style={[styles.totalLabel, { color: colors.mutedForeground }]}>Interventions</Text>
        </View>
        <View style={[styles.totalCard, { backgroundColor: palette.teal + "15", borderColor: palette.teal + "40" }]}>
          <AnimatedNumber
            value={stats.focusSessionsCompleted || 0}
            style={[styles.totalCount, { color: palette.teal }]}
          />
          <Text style={[styles.totalLabel, { color: colors.mutedForeground }]}>Focus Won</Text>
        </View>
      </View>

      <View style={[styles.listHeader, { borderBottomColor: colors.border }]}>
        <Text style={[styles.listTitle, { color: colors.foreground }]}>Activity Log</Text>
        <TouchableOpacity onPress={handleClear}>
          <Text style={[styles.clearBtn, { color: colors.destructive }]}>Clear All</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        renderItem={({ item }) => <EventItem item={item} />}
        contentContainerStyle={{ padding: 12, paddingBottom: insets.bottom + 100, gap: 8 }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Feather name="check-circle" size={48} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>Clean record</Text>
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              No blocked content in this period.
            </Text>
          </View>
        }
        scrollEnabled={filtered.length > 0}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  periodRow: {
    flexDirection: "row",
    padding: 12,
    gap: 8,
  },
  periodRowCompact: {
    flexWrap: "wrap",
  },
  periodBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: "center",
  },
  periodBtnCompact: {
    minWidth: 74,
    flexGrow: 1,
    flexBasis: "47%",
  },
  periodText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  summaryRow: {
    flexDirection: "row",
    paddingHorizontal: 12,
    gap: 10,
    marginBottom: 8,
  },
  summaryRowCompact: {
    flexDirection: "column",
  },
  totalCard: {
    flex: 1,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  totalCount: { fontSize: 36, fontFamily: "Inter_700Bold" },
  totalLabel: { fontSize: 12, fontFamily: "Inter_500Medium" },
  miniStats: {
    flexDirection: "column",
    gap: 6,
    justifyContent: "center",
  },
  miniStatsCompact: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  miniStat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    minWidth: 72,
  },
  miniCount: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  listTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  clearBtn: { fontSize: 14, fontFamily: "Inter_500Medium" },
  eventItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  eventIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  eventContent: { flex: 1 },
  eventItem_text: { fontSize: 14, fontFamily: "Inter_500Medium" },
  eventReason: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  eventMeta: { alignItems: "flex-end", gap: 2 },
  eventType: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  eventTime: { fontSize: 11, fontFamily: "Inter_400Regular" },
  empty: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_600SemiBold" },
  emptyText: { fontSize: 14, fontFamily: "Inter_400Regular", textAlign: "center" },
});
