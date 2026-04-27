import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { useColors } from "@/theme/useColors";
import { useApp } from "@/state/AppContext";
import { CircularProgress } from "@/components/CircularProgress";
import { PulseRing } from "@/components/PulseRing";
import palette from "@/theme/palette";

const DURATIONS = [
  { label: "30m", minutes: 30, desc: "Quick reset" },
  { label: "1h", minutes: 60, desc: "Deep work" },
  { label: "3h", minutes: 180, desc: "Half-day" },
  { label: "8h", minutes: 480, desc: "Full day" },
];

const APP_LIST = [
  { name: "TikTok", icon: "video" as const, category: "Social" },
  { name: "Instagram", icon: "camera" as const, category: "Social" },
  { name: "Facebook", icon: "users" as const, category: "Social" },
  { name: "Snapchat", icon: "aperture" as const, category: "Social" },
  { name: "Twitter", icon: "twitter" as const, category: "Social" },
  { name: "YouTube", icon: "play-circle" as const, category: "Entertainment" },
  { name: "Netflix", icon: "tv" as const, category: "Entertainment" },
  { name: "Gaming", icon: "activity" as const, category: "Games" },
];

function formatTime(ms: number): string {
  const totalSecs = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function ActiveSession({
  remaining,
  progress,
  blockedApps,
  onEnd,
}: {
  remaining: number;
  progress: number;
  blockedApps: string[];
  duration: number;
  onEnd: () => void;
}) {
  const colors = useColors();
  const breathe = useSharedValue(1);

  useEffect(() => {
    breathe.value = withRepeat(
      withSequence(
        withTiming(1.04, { duration: 3000, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 3000, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      false
    );
  }, []);

  const breatheStyle = useAnimatedStyle(() => ({
    transform: [{ scale: breathe.value }],
  }));

  const percentDone = Math.round(progress * 100);

  return (
    <View style={[styles.activeOuter, { backgroundColor: colors.background }]}>
      <View style={styles.backgroundPulse}>
        <PulseRing color={colors.primary} size={400} delay={0} />
        <PulseRing color={colors.primary} size={400} delay={3000} />
      </View>
      <View style={styles.activeInner}>
        <View style={[styles.activeHeader, { borderBottomColor: colors.border }]}>
          <View style={[styles.headerBadge, { backgroundColor: colors.primary + "18" }]}>
            <View style={[styles.headerDot, { backgroundColor: colors.primary }]} />
            <Text style={[styles.headerBadgeText, { color: colors.primary }]}>Focus Active</Text>
          </View>
        </View>

        <View style={styles.ringSection}>
          <Animated.View style={breatheStyle}>
            <CircularProgress
              progress={progress}
              size={240}
              strokeWidth={10}
              color={colors.primary}
              bgColor={colors.border}
            >
              <View style={styles.timerInner}>
                <Text style={[styles.timerText, { color: colors.foreground }]}>
                  {formatTime(remaining)}
                </Text>
                <Text style={[styles.timerLabel, { color: colors.mutedForeground }]}>
                  remaining
                </Text>
                <View style={[styles.percentBadge, { backgroundColor: colors.primary + "18" }]}>
                  <Text style={[styles.percentText, { color: colors.primary }]}>{percentDone}% done</Text>
                </View>
              </View>
            </CircularProgress>
          </Animated.View>
        </View>

        <View style={styles.blockedSection}>
          <Text style={[styles.blockedTitle, { color: colors.mutedForeground }]}>BLOCKING</Text>
          <View style={styles.blockedApps}>
            {blockedApps.map(app => (
              <View
                key={app}
                style={[styles.blockedPill, { backgroundColor: colors.destructive + "12", borderColor: colors.destructive + "30" }]}
              >
                <Feather name="x-circle" size={12} color={colors.destructive} />
                <Text style={[styles.blockedPillText, { color: colors.destructive }]}>{app}</Text>
              </View>
            ))}
          </View>
        </View>

        <TouchableOpacity
          style={[styles.endBtn, { backgroundColor: colors.destructive + "10", borderColor: colors.destructive + "30" }]}
          onPress={onEnd}
          activeOpacity={0.7}
        >
          <Feather name="x" size={18} color={colors.destructive} />
          <Text style={[styles.endBtnText, { color: colors.destructive }]}>End Session Early</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function FocusScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { focus, updateFocus, incrementFocusSessions } = useApp();
  const [selectedDuration, setSelectedDuration] = useState(60);
  const [selectedApps, setSelectedApps] = useState<string[]>([]);
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (!focus.active || !focus.startTime) return;
    const total = focus.duration * 60 * 1000;
    setRemaining(Math.max(0, total - (Date.now() - focus.startTime)));
    const interval = setInterval(() => {
      const rem = Math.max(0, total - (Date.now() - (focus.startTime ?? 0)));
      setRemaining(rem);
      if (rem === 0) {
        void (async () => {
          await incrementFocusSessions();
          await updateFocus({ active: false, startTime: null });
          if (Platform.OS !== "web") {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }
        })();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [focus.active, focus.startTime, incrementFocusSessions, updateFocus]);

  const toggleApp = (appName: string) => {
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedApps(prev =>
      prev.includes(appName) ? prev.filter(a => a !== appName) : [...prev, appName]
    );
  };

  const startFocus = async () => {
    if (selectedApps.length === 0) {
      Alert.alert("Select Apps", "Select at least one app to block during focus mode.");
      return;
    }
    if (Platform.OS !== "web") await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await updateFocus({
      active: true,
      startTime: Date.now(),
      duration: selectedDuration,
      blockedApps: selectedApps,
    });
  };

  const endFocus = () => {
    Alert.alert(
      "End Focus Session?",
      "You'll lose your progress on this session.",
      [
        { text: "Keep Going", style: "cancel" },
        {
          text: "End Session",
          style: "destructive",
          onPress: async () => {
            if (Platform.OS !== "web") await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            await updateFocus({ active: false, startTime: null });
            setSelectedApps([]);
          },
        },
      ]
    );
  };

  const progress = focus.active && focus.startTime
    ? Math.min(1, (Date.now() - focus.startTime) / (focus.duration * 60 * 1000))
    : 0;

  if (focus.active) {
    return (
      <ActiveSession
        remaining={remaining}
        progress={progress}
        blockedApps={focus.blockedApps}
        duration={focus.duration}
        onEnd={endFocus}
      />
    );
  }

  const activeDuration = DURATIONS.find(d => d.minutes === selectedDuration)!;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
    >
      <View style={[styles.heroBanner, { backgroundColor: colors.primary + "10", borderColor: colors.primary + "25" }]}>
        <Feather name="clock" size={22} color={colors.primary} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.heroTitle, { color: colors.foreground }]}>Focus Mode</Text>
          <Text style={[styles.heroSub, { color: colors.mutedForeground }]}>
            Block distracting apps and stay on track
          </Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>DURATION</Text>
        <View style={styles.durations}>
          {DURATIONS.map(d => {
            const selected = selectedDuration === d.minutes;
            return (
              <TouchableOpacity
                key={d.minutes}
                style={[
                  styles.durationBtn,
                  {
                    backgroundColor: selected ? colors.primary : colors.card,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => {
                  setSelectedDuration(d.minutes);
                  if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                }}
                activeOpacity={0.8}
              >
                <Text style={[styles.durationLabel, { color: selected ? colors.primaryForeground : colors.foreground }]}>
                  {d.label}
                </Text>
                <Text style={[styles.durationDesc, { color: selected ? colors.primaryForeground + "CC" : colors.mutedForeground }]}>
                  {d.desc}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
          SELECT APPS TO BLOCK {selectedApps.length > 0 ? `(${selectedApps.length})` : ""}
        </Text>
        <View style={styles.appsList}>
          {APP_LIST.map(app => {
            const selected = selectedApps.includes(app.name);
            return (
              <TouchableOpacity
                key={app.name}
                style={[
                  styles.appRow,
                  {
                    backgroundColor: selected ? colors.primary + "0E" : colors.card,
                    borderColor: selected ? colors.primary + "50" : colors.border,
                  },
                ]}
                onPress={() => toggleApp(app.name)}
                activeOpacity={0.7}
              >
                <View style={[styles.appIcon, { backgroundColor: selected ? colors.primary + "20" : colors.secondary }]}>
                  <Feather name={app.icon} size={18} color={selected ? colors.primary : colors.mutedForeground} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.appName, { color: colors.foreground }]}>{app.name}</Text>
                  <Text style={[styles.appCategory, { color: colors.mutedForeground }]}>{app.category}</Text>
                </View>
                <View
                  style={[
                    styles.checkbox,
                    {
                      backgroundColor: selected ? colors.primary : "transparent",
                      borderColor: selected ? colors.primary : colors.border,
                    },
                  ]}
                >
                  {selected && <Feather name="check" size={12} color="#fff" />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <TouchableOpacity
          style={[styles.startBtn, { opacity: selectedApps.length > 0 ? 1 : 0.5 }]}
          onPress={startFocus}
          disabled={selectedApps.length === 0}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={[palette.teal, palette.purple]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.startBtnGradient}
          >
            <Feather name="play" size={20} color={palette.white} />
            <Text style={styles.startBtnText}>
              Start {activeDuration.label} Focus Session
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  heroBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    margin: 16,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  heroTitle: { fontSize: 16, fontFamily: "Inter_700Bold" },
  heroSub: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  section: { paddingHorizontal: 16, marginBottom: 20 },
  sectionTitle: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 0.8, marginBottom: 12 },
  durations: { flexDirection: "row", gap: 10 },
  durationBtn: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    gap: 4,
  },
  durationLabel: { fontSize: 18, fontFamily: "Inter_700Bold" },
  durationDesc: { fontSize: 11, fontFamily: "Inter_400Regular" },
  appsList: { gap: 8 },
  appRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  appIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  appName: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  appCategory: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 1 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  startBtn: {
    borderRadius: 16,
    overflow: "hidden",
  },
  startBtnGradient: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 17,
  },
  startBtnText: { fontSize: 16, fontFamily: "Inter_700Bold", color: palette.white },
  activeOuter: { flex: 1, justifyContent: "center", alignItems: "center" },
  backgroundPulse: {
    position: "absolute",
    zIndex: 0,
    opacity: 0.15,
  },
  activeInner: { flex: 1, width: "100%", padding: 16, zIndex: 1 },
  activeHeader: {
    paddingBottom: 16,
    marginBottom: 16,
    borderBottomWidth: 1,
    alignItems: "center",
  },
  headerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
  },
  headerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  headerBadgeText: { fontSize: 13, fontFamily: "Inter_700Bold" },
  ringSection: { alignItems: "center", marginVertical: 24 },
  timerInner: { alignItems: "center", gap: 4 },
  timerText: { fontSize: 48, fontFamily: "Inter_700Bold", letterSpacing: -1 },
  timerLabel: { fontSize: 13, fontFamily: "Inter_500Medium" },
  percentBadge: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  percentText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  blockedSection: { gap: 10, marginBottom: 24 },
  blockedTitle: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 0.8 },
  blockedApps: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  blockedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  blockedPillText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  endBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  endBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
});
