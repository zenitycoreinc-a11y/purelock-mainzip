import React, { useEffect, useState } from "react";
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppearanceMode } from "@/services/storage";
import { TactileToggle } from "@/components/TactileToggle";
import {
  getSystemProtectionStatus,
  openAccessibilitySettings,
  openInputMethodPicker,
  openKeyboardSettings,
  openVpnSettings,
  startVpnService,
} from "@/features/system-enforcement/native";
import {
  describeSystemProtectionStatus,
  getSystemProtectionChecklist,
} from "@/features/system-enforcement/status";
import { useApp } from "@/state/AppContext";
import palette from "@/theme/palette";
import { useColors } from "@/theme/useColors";

const STOP_REASONS = [
  "Medical appointment",
  "Technical testing",
  "Temporary need",
  "Other",
];

const APPEARANCE_OPTIONS: Array<{
  value: AppearanceMode;
  label: string;
  icon: keyof typeof Feather.glyphMap;
}> = [
  { value: "system", label: "System", icon: "monitor" },
  { value: "light", label: "Light", icon: "sun" },
  { value: "dark", label: "Dark", icon: "moon" },
];

type ToggleSettingKey =
  | "dnsBlocking"
  | "keywordFiltering"
  | "imageDetection"
  | "appBlocking"
  | "safeBrowser";

interface SettingRowProps {
  label: string;
  description?: string;
  icon: keyof typeof Feather.glyphMap;
  iconColor: string;
  right?: React.ReactNode;
  onPress?: () => void;
  danger?: boolean;
}

function SettingRow({
  label,
  description,
  icon,
  iconColor,
  right,
  onPress,
  danger,
}: SettingRowProps) {
  const colors = useColors();

  return (
    <Pressable
      style={[
        styles.row,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
      onPress={onPress}
      android_ripple={{ color: colors.secondary }}
    >
      <View style={[styles.rowIcon, { backgroundColor: iconColor + "20" }]}>
        <Feather
          name={icon}
          size={18}
          color={danger ? colors.destructive : iconColor}
        />
      </View>
      <View style={styles.rowContent}>
        <Text
          style={[
            styles.rowLabel,
            { color: danger ? colors.destructive : colors.foreground },
          ]}
        >
          {label}
        </Text>
        {description ? (
          <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>
            {description}
          </Text>
        ) : null}
      </View>
      {right ||
        (onPress && !right ? (
          <Feather
            name="chevron-right"
            size={20}
            color={colors.mutedForeground}
          />
        ) : null)}
    </Pressable>
  );
}

function SectionHeader({ title }: { title: string }) {
  const colors = useColors();

  return <Text style={[styles.sectionHeader, { color: colors.mutedForeground }]}>{title}</Text>;
}

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isCompactPhone = width <= 360;
  const isTablet = width >= 768;
  const {
    settings,
    updateSettings,
    stopProtection,
    startStopProtection,
    cancelStopProtection,
    clearAllStats,
  } = useApp();
  const [showStopModal, setShowStopModal] = useState(false);
  const [selectedReason, setSelectedReason] = useState("");
  const [systemStatus, setSystemStatus] = useState<Awaited<
    ReturnType<typeof getSystemProtectionStatus>
  > | null>(null);
  const switchTrackColor = { false: colors.secondary, true: colors.primary };
  const switchThumbColor = (enabled: boolean) =>
    enabled
      ? colors.primaryForeground
      : colors.isDark
        ? colors.foreground
        : colors.cardForeground;

  const toggleSetting = async (key: ToggleSettingKey) => {
    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }

    await updateSettings({ [key]: !settings[key] });
  };

  const updateAppearanceMode = async (appearanceMode: AppearanceMode) => {
    if (Platform.OS !== "web") {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    await updateSettings({ appearanceMode });
  };

  const handleStopProtection = () => {
    if (stopProtection.active) {
      Alert.alert(
        "Restart Protection",
        "Are you sure you want to restart protection now?",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Restart Now",
            onPress: async () => {
              if (Platform.OS !== "web") {
                await Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Success,
                );
              }
              await cancelStopProtection();
            },
          },
        ],
      );
      return;
    }

    setShowStopModal(true);
  };

  const confirmStopProtection = async () => {
    if (!selectedReason) {
      Alert.alert("Select Reason", "Please select a reason to continue.");
      return;
    }

    if (Platform.OS !== "web") {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
    await startStopProtection(selectedReason);
    setShowStopModal(false);
    setSelectedReason("");
  };

  const handleClearStats = () => {
    Alert.alert(
      "Clear Statistics",
      "This will permanently delete all activity history.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            if (Platform.OS !== "web") {
              await Haptics.notificationAsync(
                Haptics.NotificationFeedbackType.Warning,
              );
            }
            await clearAllStats();
          },
        },
      ],
    );
  };

  const refreshSystemStatus = async () => {
    const nextStatus = await getSystemProtectionStatus();
    setSystemStatus(nextStatus);
  };

  useEffect(() => {
    refreshSystemStatus();
    // Poll for status changes while on this screen
    const interval = setInterval(refreshSystemStatus, 3000);
    return () => clearInterval(interval);
  }, []);

  const handleSystemAction = async (
    action: () => Promise<boolean>,
    unavailableMessage: string,
  ) => {
    const opened = await action();

    if (!opened) {
      Alert.alert("Unavailable", unavailableMessage);
      return;
    }

    if (action === openVpnSettings) {
      // If they just opened VPN settings, try to start the service as well
      await startVpnService();
    }

    await refreshSystemStatus();
  };

  const renderToggle = (key: ToggleSettingKey) => (
    <TactileToggle
      value={settings[key]}
      onValueChange={() => toggleSetting(key)}
    />
  );

  const protectionSummary = systemStatus
    ? describeSystemProtectionStatus(systemStatus)
    : "Checking Android protection state.";
  const protectionChecklist = systemStatus
    ? getSystemProtectionChecklist(systemStatus).join(" ")
    : "Waiting for native status.";

  return (
    <>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
      >
        <View
          style={[
            styles.heroSection,
            isTablet ? styles.heroSectionTablet : null,
            isCompactPhone ? styles.heroSectionCompact : null,
          ]}
        >
          <View
            style={[
              styles.heroCard,
              isCompactPhone ? styles.heroCardCompact : null,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.heroIcon, { backgroundColor: colors.accent }]}>
              <Feather
                name={colors.isDark ? "moon" : "sun"}
                size={24}
                color={colors.primary}
              />
            </View>
            <View style={styles.heroCopy}>
              <Text style={[styles.heroEyebrow, { color: colors.mutedForeground }]}>
                APP EXPERIENCE
              </Text>
              <Text
                style={[
                  styles.heroTitle,
                  isCompactPhone ? styles.heroTitleCompact : null,
                  { color: colors.foreground },
                ]}
              >
                Quiet, intentional, and easier to trust.
              </Text>
              <Text
                style={[
                  styles.heroDesc,
                  isCompactPhone ? styles.heroDescCompact : null,
                  { color: colors.mutedForeground },
                ]}
              >
                Tune the visual mode, review your protection layers, and control
                the app without the prototype feel.
              </Text>
            </View>
          </View>
        </View>

        <SectionHeader title="APPEARANCE" />
        <View
          style={[
            styles.appearanceRow,
            isCompactPhone ? styles.appearanceRowCompact : null,
          ]}
        >
          {APPEARANCE_OPTIONS.map((option) => {
            const selected = settings.appearanceMode === option.value;

            return (
              <Pressable
                key={option.value}
                style={[
                  styles.appearanceCard,
                  isCompactPhone ? styles.appearanceCardCompact : null,
                  {
                    backgroundColor: selected ? colors.accent : colors.card,
                    borderColor: selected ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => updateAppearanceMode(option.value)}
                android_ripple={{ color: colors.secondary }}
              >
                <Feather
                  name={option.icon}
                  size={20}
                  color={selected ? colors.primary : colors.mutedForeground}
                />
                <Text
                  style={[
                    styles.appearanceLabel,
                    {
                      color: selected ? colors.foreground : colors.mutedForeground,
                    },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <SectionHeader title="PROTECTION LAYERS" />
        <View style={styles.group}>
          <SettingRow
            label="DNS Website Blocking"
            description="Block 250+ adult domains"
            icon="shield"
            iconColor={palette.teal}
            right={renderToggle("dnsBlocking")}
          />
          <SettingRow
            label="Keyword Filtering"
            description="Block explicit search terms"
            icon="filter"
            iconColor={palette.purple}
            right={renderToggle("keywordFiltering")}
          />
          <SettingRow
            label="Image Detection"
            description="AI-powered content filtering"
            icon="eye"
            iconColor={palette.rose}
            right={renderToggle("imageDetection")}
          />
          <SettingRow
            label="App Guard"
            description="Block known adult apps"
            icon="smartphone"
            iconColor={palette.amber}
            right={renderToggle("appBlocking")}
          />
          <SettingRow
            label="Safe Browser"
            description="Enforce safe browsing mode"
            icon="compass"
            iconColor={palette.green}
            right={renderToggle("safeBrowser")}
          />
        </View>

        <SectionHeader title="SYSTEM PROTECTION" />
        <View style={styles.group}>
          <SettingRow
            label="Android Enforcement Status"
            description={protectionSummary}
            icon={
              systemStatus?.platformSupported &&
              systemStatus.vpnConsentGranted &&
              systemStatus.accessibilityServiceEnabled
                ? "shield"
                : "alert-triangle"
            }
            iconColor={
              systemStatus?.platformSupported &&
              systemStatus.vpnConsentGranted &&
              systemStatus.accessibilityServiceEnabled
                ? colors.success
                : colors.warning
            }
          />
          <SettingRow
            label="Review VPN Setup"
            description="Open Android VPN settings and confirm device-wide filtering permission."
            icon="settings"
            iconColor={palette.teal}
            onPress={() =>
              handleSystemAction(
                openVpnSettings,
                "VPN setup opens only in an Android build with the native enforcement module.",
              )
            }
          />
          <SettingRow
            label="Enable Content Blocking"
            description="Grant accessibility permission so PureLock can intercept explicit content across browsers, search surfaces, and known adult apps."
            icon="eye-off"
            iconColor={palette.rose}
            onPress={() =>
              handleSystemAction(
                openAccessibilitySettings,
                "Accessibility settings open only in an Android build with the native enforcement module.",
              )
            }
          />
          <SettingRow
            label="Review Keyboard Setup"
            description="Enable the PureLock keyboard so explicit searches can be blocked before launch."
            icon="edit-3"
            iconColor={palette.purple}
            onPress={() =>
              handleSystemAction(
                openKeyboardSettings,
                "Keyboard settings open only in an Android build with the native enforcement module.",
              )
            }
          />
          <SettingRow
            label="Choose Protection Keyboard"
            description={protectionChecklist}
            icon="check-circle"
            iconColor={palette.amber}
            onPress={() =>
              handleSystemAction(
                openInputMethodPicker,
                "The Android keyboard picker is unavailable on this platform.",
              )
            }
          />
          <SettingRow
            label="Refresh Native Status"
            description="Re-check whether VPN, accessibility, and keyboard enforcement are active."
            icon="refresh-cw"
            iconColor={colors.primary}
            onPress={refreshSystemStatus}
          />
        </View>

        <SectionHeader title="SECURITY" />
        <View style={styles.group}>
          <SettingRow
            label={stopProtection.active ? "Restart Protection" : "Pause Protection"}
            description={
              stopProtection.active
                ? "Re-enable all protections now"
                : "Disable for 24 hours with delay"
            }
            icon={stopProtection.active ? "shield" : "shield-off"}
            iconColor={stopProtection.active ? colors.success : colors.warning}
            onPress={handleStopProtection}
            danger={!stopProtection.active}
          />
        </View>

        <SectionHeader title="DATA" />
        <View style={styles.group}>
          <SettingRow
            label="Clear Statistics"
            description="Delete all activity history"
            icon="trash-2"
            iconColor={colors.destructive}
            onPress={handleClearStats}
            danger
          />
        </View>

        <SectionHeader title="ABOUT" />
        <View style={styles.group}>
          <SettingRow
            label="PureLock"
            description="Version 1.0.0 - Offline-first protection"
            icon="info"
            iconColor={colors.primary}
          />
          <SettingRow
            label="Privacy Policy"
            description="All data stays on your device"
            icon="lock"
            iconColor={colors.mutedForeground}
          />
        </View>
      </ScrollView>

      <Modal visible={showStopModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.modalIcon, { backgroundColor: colors.warning + "20" }]}>
              <Feather
                name="alert-triangle"
                size={28}
                color={colors.warning}
              />
            </View>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              Pause Protection
            </Text>
            <Text style={[styles.modalDesc, { color: colors.mutedForeground }]}>
              Protection will pause for 24 hours. Please select a reason.
            </Text>
            <View style={styles.reasons}>
              {STOP_REASONS.map((reason) => (
                <Pressable
                  key={reason}
                  style={[
                    styles.reason,
                    {
                      backgroundColor:
                        selectedReason === reason
                          ? colors.warning + "20"
                          : colors.secondary,
                      borderColor:
                        selectedReason === reason ? colors.warning : colors.border,
                    },
                  ]}
                  onPress={() => setSelectedReason(reason)}
                  android_ripple={{ color: colors.secondary }}
                >
                  <Feather
                    name={
                      selectedReason === reason
                        ? "check-circle"
                        : "circle"
                    }
                    size={16}
                    color={
                      selectedReason === reason
                        ? colors.warning
                        : colors.mutedForeground
                    }
                  />
                  <Text style={[styles.reasonText, { color: colors.foreground }]}>
                    {reason}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              style={[styles.modalConfirm, { backgroundColor: colors.warning }]}
              onPress={confirmStopProtection}
              android_ripple={{ color: colors.warning + "55" }}
            >
              <Text
                style={[
                  styles.modalConfirmText,
                  { color: colors.warningForeground },
                ]}
              >
                Pause for 24 Hours
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setShowStopModal(false);
                setSelectedReason("");
              }}
            >
              <Text style={[styles.modalCancel, { color: colors.mutedForeground }]}>
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  heroSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  heroSectionCompact: {
    paddingHorizontal: 12,
  },
  heroSectionTablet: {
    paddingHorizontal: 24,
  },
  heroCard: {
    flexDirection: "row",
    gap: 14,
    padding: 18,
    borderRadius: 24,
    borderWidth: 1,
  },
  heroCardCompact: {
    gap: 10,
    padding: 14,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  heroCopy: { flex: 1, gap: 4 },
  heroEyebrow: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.9,
  },
  heroTitle: { fontSize: 18, fontFamily: "Inter_700Bold", lineHeight: 24 },
  heroTitleCompact: { fontSize: 16, lineHeight: 22 },
  heroDesc: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 19 },
  heroDescCompact: { fontSize: 12, lineHeight: 17 },
  sectionHeader: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1,
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 8,
  },
  appearanceRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
  },
  appearanceRowCompact: {
    flexWrap: "wrap",
    rowGap: 8,
    paddingHorizontal: 12,
  },
  appearanceCard: {
    flex: 1,
    alignItems: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  appearanceCardCompact: {
    minWidth: "31%",
    paddingVertical: 12,
  },
  appearanceLabel: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  group: {
    marginHorizontal: 12,
    borderRadius: 18,
    overflow: "hidden",
    gap: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 15,
    borderWidth: 1,
    borderRadius: 16,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  rowContent: { flex: 1 },
  rowLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  rowDesc: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 3,
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalCard: {
    padding: 24,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    gap: 16,
    alignItems: "center",
  },
  modalIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold" },
  modalDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  reasons: { width: "100%", gap: 8 },
  reason: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  reasonText: { fontSize: 15, fontFamily: "Inter_500Medium" },
  modalConfirm: {
    width: "100%",
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
  },
  modalConfirmText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  modalCancel: { fontSize: 15, fontFamily: "Inter_400Regular", paddingVertical: 8 },
});
