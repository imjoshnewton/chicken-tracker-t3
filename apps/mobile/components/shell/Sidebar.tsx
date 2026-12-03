import { router, useGlobalSearchParams, useRootNavigationState, useSegments, type Href } from "expo-router";
import { useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import AddFlockModal from "../AddFlockModal";
import { fontFamily } from "../../constants/theme";
import { SIDEBAR_WIDTH } from "../../lib/layout";
import { trpc } from "../../lib/trpc";
import {
  TABS,
  appStackRootIsTabs,
  flockSwitchPlan,
  sidebarNavPlan,
  wideNavKey,
  type NavKey,
  type NavPlan,
} from "../../lib/wideNav";
import { useAddSheet } from "../../providers/AddSheetProvider";
import { useCurrentFlock } from "../../providers/CurrentFlockProvider";
import { useTheme } from "../../providers/ThemeProvider";
import { FlockSwitcherSheet } from "../sheets/FlockSwitcherSheet";
import { Icon, type IconName } from "../ui/Icon";
import { pressedStyle } from "../ui/pressed";
import type { SheetHandle } from "../ui/Sheet";
import { LogoMark } from "./LogoMark";

/**
 * Runs a sidebar plan on the (app) stack: pop to its first entry (the existing tabs, so tab state survives), make
 * that the tabs if a cold deep link left something else there, then switch tab or push.
 */
function runNavPlan(plan: NavPlan, rootIsTabs: boolean) {
  if (plan.kind === "none") return;
  if (router.canDismiss()) router.dismissAll();
  if (!rootIsTabs) router.replace(TABS as Href);
  if (plan.kind === "tab") router.navigate(plan.href as Href);
  else router.push(plan.href as Href);
}

const PRIMARY: { key: NavKey; label: string; icon: IconName }[] = [
  { key: "today", label: "Today", icon: "today" },
  { key: "trends", label: "Trends", icon: "trends" },
  { key: "history", label: "History", icon: "history" },
  { key: "flock", label: "Flock", icon: "flock" },
];

type NavPillProps = {
  label: string;
  icon: IconName;
  active: boolean;
  onPress(): void;
  accessibilityLabel?: string;
  trailing?: ReactNode;
};

function NavPill({ label, icon, active, onPress, accessibilityLabel, trailing }: NavPillProps) {
  const { colors, hero } = useTheme();
  const fg = active ? hero.text : colors.textAccent;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.pill,
        active && { backgroundColor: hero.bg },
        pressed && pressedStyle.pressed,
      ]}
    >
      <Icon name={icon} size={20} color={fg} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.4}
        style={[styles.pillLabel, { color: fg, fontFamily: active ? fontFamily.bodySemi : fontFamily.bodyMedium }]}
      >
        {label}
      </Text>
      {trailing}
    </Pressable>
  );
}

/** The wide-window navigation column (the web shell's sidebar): logo, flock switcher, nav, Add, then the bottom group. */
export function Sidebar() {
  const { colors, hero } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  const { flockId, flock, isLoading } = useCurrentFlock();
  const { open: openAdd } = useAddSheet();
  const segments = useSegments();
  const params = useGlobalSearchParams<{ flockId?: string }>();
  const rootState = useRootNavigationState();
  const unreadQuery = trpc.auth.getUserUnreadNotifications.useQuery(undefined, { refetchInterval: 30000 });
  const switcher = useRef<SheetHandle>(null);
  const [showAddFlock, setShowAddFlock] = useState(false);

  const active = wideNavKey(segments);
  const routeFlockId = typeof params.flockId === "string" ? params.flockId : null;
  const rootIsTabs = appStackRootIsTabs(rootState as Parameters<typeof appStackRootIsTabs>[0]);
  const go = (target: NavKey, currentFlockId: string | null = flockId) =>
    runNavPlan(sidebarNavPlan({ key: active, flockId: routeFlockId }, target, currentFlockId), rootIsTabs);

  const unread = unreadQuery.data?.length ?? 0;
  const flockName = flock?.name ?? (isLoading ? "Loading…" : "No flock yet");
  const switcherLabel = isLoading ? "Flocks, loading" : `Switch flock, ${flockName}`;

  return (
    <View style={[styles.sidebar, { backgroundColor: colors.surface, borderRightColor: colors.border }]}>
      <ScrollView
        accessibilityRole="menu"
        contentContainerStyle={[styles.content, { paddingTop: top + 24, paddingBottom: bottom + 16 }]}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={() => go("today")}
          accessibilityRole="button"
          accessibilityLabel="FlockNerd home"
          style={({ pressed }) => [styles.brand, pressed && pressedStyle.pressed]}
        >
          <LogoMark size={40} />
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            style={[styles.brandText, { color: colors.primary }]}
          >
            FlockNerd
          </Text>
        </Pressable>

        <Pressable
          onPress={() => switcher.current?.present()}
          accessibilityRole="button"
          accessibilityLabel={switcherLabel}
          style={({ pressed }) => [
            styles.switcher,
            { backgroundColor: colors.bg, borderColor: colors.border },
            pressed && pressedStyle.pressed,
          ]}
        >
          <View style={styles.switcherText}>
            <Text maxFontSizeMultiplier={1.4} style={[styles.caption, { color: colors.textMuted }]}>
              Flock
            </Text>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[styles.flockName, { color: colors.text }]}>
              {flockName}
            </Text>
          </View>
          <Icon name="chevronDown" size={18} color={colors.textMuted} />
        </Pressable>

        <View style={styles.group}>
          {PRIMARY.map((item) => (
            <NavPill
              key={item.key}
              label={item.label}
              icon={item.icon}
              active={active === item.key}
              onPress={() => go(item.key)}
            />
          ))}
        </View>

        <Pressable
          onPress={openAdd}
          accessibilityRole="button"
          accessibilityLabel="Add expense"
          style={({ pressed }) => [styles.add, { backgroundColor: hero.warm }, pressed && pressedStyle.pressed]}
        >
          <Icon name="plus" size={20} color={hero.onWarm} />
          <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[styles.addLabel, { color: hero.onWarm }]}>
            Add
          </Text>
        </Pressable>

        <View style={styles.spacer} />

        <View style={[styles.group, styles.bottomGroup, { borderTopColor: colors.divider }]}>
          <NavPill
            label="Notifications"
            icon="bell"
            active={active === "notifications"}
            onPress={() => go("notifications")}
            accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
            trailing={
              unread > 0 ? (
                <View
                  accessible={false}
                  style={[
                    styles.dot,
                    {
                      backgroundColor: hero.warm,
                      borderColor: active === "notifications" ? hero.bg : colors.surface,
                    },
                  ]}
                />
              ) : null
            }
          />
          <NavPill
            label="Settings"
            icon="settings"
            active={active === "settings"}
            onPress={() => go("settings")}
          />
        </View>
      </ScrollView>

      <FlockSwitcherSheet
        ref={switcher}
        onOpenFlock={(id) => go("flock", id)}
        onAddFlock={() => setShowAddFlock(true)}
        onSelected={(id) => {
          // Re-picking the flock already on screen keeps the page.
          if (id !== routeFlockId) runNavPlan(flockSwitchPlan(segments, id), rootIsTabs);
        }}
      />
      <AddFlockModal visible={showAddFlock} onClose={() => setShowAddFlock(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: { width: SIDEBAR_WIDTH, borderRightWidth: 1 },
  content: { flexGrow: 1, paddingHorizontal: 16, gap: 20 },
  brand: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 6 },
  brandText: { flexShrink: 1, fontFamily: fontFamily.display, fontSize: 22 },
  switcher: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  switcherText: { flex: 1, minWidth: 0 },
  caption: { fontFamily: fontFamily.body, fontSize: 12 },
  flockName: { fontFamily: fontFamily.bodySemi, fontSize: 15 },
  group: { gap: 4 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 14,
  },
  pillLabel: { flex: 1, fontSize: 15 },
  add: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
  },
  addLabel: { flexShrink: 1, fontFamily: fontFamily.bodySemi, fontSize: 15 },
  spacer: { flexGrow: 1 },
  bottomGroup: { borderTopWidth: 1, paddingTop: 12 },
  dot: { width: 13, height: 13, borderRadius: 7, borderWidth: 2 },
});
