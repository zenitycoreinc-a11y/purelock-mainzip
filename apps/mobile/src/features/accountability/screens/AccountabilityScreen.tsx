import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Share,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useColors } from "@/theme/useColors";
import { useApp } from "@/state/AppContext";

function timeAgo(ts: number): string {
  const diff = Date.now() - ts;
  const days = Math.floor(diff / 86_400_000);

  if (days > 0) {
    return `${days} day${days > 1 ? "s" : ""} ago`;
  }

  const hours = Math.floor(diff / 3_600_000);

  if (hours > 0) {
    return `${hours} hour${hours > 1 ? "s" : ""} ago`;
  }

  return "Just now";
}

export default function AccountabilityScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    accountability,
    createAccountabilityInvite,
    linkAccountabilityPartner,
    unlinkAccountabilityPartner,
    stats,
  } = useApp();
  const [contactInput, setContactInput] = useState("");
  const [nameInput, setNameInput] = useState("");

  const generateInvite = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await createAccountabilityInvite();
  };

  const shareCode = async () => {
    if (!accountability.inviteCode) {
      return;
    }

    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    await Share.share({
      message: `PureLock accountability invite code: ${accountability.inviteCode}\n\nUse this code to connect as my accountability partner.`,
    });
  };

  const linkPartner = async () => {
    if (!nameInput.trim() || !contactInput.trim()) {
      Alert.alert("Required", "Please enter partner name and contact.");
      return;
    }

    if (!accountability.inviteCode) {
      Alert.alert("Generate Code", "Please generate an invite code first.");
      return;
    }

    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await linkAccountabilityPartner(nameInput, contactInput);
    setNameInput("");
    setContactInput("");
  };

  const removePartner = () => {
    Alert.alert(
      "Remove Partner",
      `Remove ${accountability.name} as your accountability partner?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            await Haptics.notificationAsync(
              Haptics.NotificationFeedbackType.Warning,
            );
            await unlinkAccountabilityPartner();
          },
        },
      ],
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
    >
      {accountability.linked ? (
        <>
          <View
            style={[
              styles.partnerCard,
              {
                backgroundColor: colors.success + "10",
                borderColor: colors.success + "30",
              },
            ]}
          >
            <View
              style={[
                styles.avatarCircle,
                { backgroundColor: colors.success + "20" },
              ]}
            >
              <Feather name="user-check" size={32} color={colors.success} />
            </View>
            <View style={styles.partnerInfo}>
              <Text style={[styles.partnerName, { color: colors.foreground }]}>
                {accountability.name}
              </Text>
              <Text
                style={[styles.partnerContact, { color: colors.mutedForeground }]}
              >
                {accountability.contact}
              </Text>
              {accountability.linkedAt && (
                <Text
                  style={[styles.partnerSince, { color: colors.mutedForeground }]}
                >
                  Partner since {timeAgo(accountability.linkedAt)}
                </Text>
              )}
            </View>
            <View
              style={[styles.connectedBadge, { backgroundColor: colors.success }]}
            >
              <Feather name="check" size={12} color="#fff" />
            </View>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
              ACTIVITY SUMMARY
            </Text>
            <View style={styles.statsRow}>
              <View
                style={[
                  styles.statBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.statNum, { color: colors.primary }]}>
                  {stats.allTimeBlocked}
                </Text>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
                  Total Blocked
                </Text>
              </View>
              <View
                style={[
                  styles.statBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.statNum, { color: colors.success }]}>
                  {stats.todayBlocked}
                </Text>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
                  Today
                </Text>
              </View>
              <View
                style={[
                  styles.statBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.statNum, { color: colors.warning }]}>
                  {stats.weekBlocked}
                </Text>
                <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>
                  This Week
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <TouchableOpacity
              style={[
                styles.removeBtn,
                {
                  borderColor: colors.destructive + "40",
                  backgroundColor: colors.destructive + "10",
                },
              ]}
              onPress={removePartner}
            >
              <Feather name="user-x" size={18} color={colors.destructive} />
              <Text
                style={[styles.removeBtnText, { color: colors.destructive }]}
              >
                Remove Partner
              </Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <View style={[styles.heroCard, { backgroundColor: colors.primary + "10" }]}>
            <Feather name="users" size={48} color={colors.primary} />
            <Text style={[styles.heroTitle, { color: colors.foreground }]}>
              Accountability Partner
            </Text>
            <Text style={[styles.heroDesc, { color: colors.mutedForeground }]}>
              Invite a trusted person to monitor your progress and help you stay
              accountable.
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
              STEP 1 - GENERATE INVITE CODE
            </Text>
            {accountability.inviteCode ? (
              <View
                style={[
                  styles.codeCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.primary + "40",
                  },
                ]}
              >
                <Text style={[styles.code, { color: colors.primary }]}>
                  {accountability.inviteCode}
                </Text>
                <TouchableOpacity
                  onPress={shareCode}
                  style={[
                    styles.copyBtn,
                    { backgroundColor: colors.primary + "20" },
                  ]}
                >
                  <Feather name="share-2" size={16} color={colors.primary} />
                  <Text style={[styles.copyText, { color: colors.primary }]}>
                    Share
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.genBtn, { backgroundColor: colors.primary }]}
                onPress={generateInvite}
              >
                <Feather name="key" size={18} color={colors.primaryForeground} />
                <Text
                  style={[styles.genBtnText, { color: colors.primaryForeground }]}
                >
                  Generate Invite Code
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>
              STEP 2 - PARTNER DETAILS
            </Text>
            <View style={styles.inputGroup}>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.foreground,
                  },
                ]}
                placeholder="Partner name"
                placeholderTextColor={colors.mutedForeground}
                value={nameInput}
                onChangeText={setNameInput}
              />
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    color: colors.foreground,
                  },
                ]}
                placeholder="Email or phone"
                placeholderTextColor={colors.mutedForeground}
                value={contactInput}
                onChangeText={setContactInput}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
          </View>

          <View style={styles.section}>
            <TouchableOpacity
              style={[styles.linkBtn, { backgroundColor: colors.primary }]}
              onPress={linkPartner}
            >
              <Feather name="link" size={18} color={colors.primaryForeground} />
              <Text
                style={[styles.linkBtnText, { color: colors.primaryForeground }]}
              >
                Link Partner
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  partnerCard: {
    margin: 16,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  partnerInfo: { flex: 1 },
  partnerName: { fontSize: 18, fontFamily: "Inter_700Bold" },
  partnerContact: { fontSize: 13, fontFamily: "Inter_400Regular", marginTop: 2 },
  partnerSince: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 4 },
  connectedBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  section: { paddingHorizontal: 16, marginBottom: 16 },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  statsRow: { flexDirection: "row", gap: 10 },
  statBox: {
    flex: 1,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    gap: 6,
  },
  statNum: { fontSize: 28, fontFamily: "Inter_700Bold" },
  statLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
  },
  removeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  removeBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  heroCard: {
    margin: 16,
    padding: 32,
    borderRadius: 20,
    alignItems: "center",
    gap: 12,
  },
  heroTitle: { fontSize: 22, fontFamily: "Inter_700Bold" },
  heroDesc: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  codeCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderRadius: 14,
    borderWidth: 2,
  },
  code: { fontSize: 28, fontFamily: "Inter_700Bold", letterSpacing: 4 },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  copyText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  genBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 14,
    borderRadius: 14,
  },
  genBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  inputGroup: { gap: 10 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  linkBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 16,
    borderRadius: 14,
  },
  linkBtnText: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
});
