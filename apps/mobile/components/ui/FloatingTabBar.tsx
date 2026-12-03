import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { fontFamily } from "../../constants/theme";
import { tabLayoutFor, visibleTabRoutes } from "../../lib/tabLayout";
import { useTheme } from "../../providers/ThemeProvider";
import { Icon, type IconName } from "./Icon";
import { IconButton } from "./IconButton";
import { pressedStyle } from "./pressed";
import { TAB_BAR_GAP } from "./useTabBarInset";

export type TabBarItem = {
  key: string;
  title: string;
  icon: IconName;
  badgeCount?: number;
  accessibilityLabel?: string;
};

type TabBarViewProps = {
  items: TabBarItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  onAdd?: () => void;
  windowWidth: number;
  /** false renders the bar inline (no absolute positioning, no safe-area offset), for the gallery. */
  floating?: boolean;
};

export function TabBarView({
  items,
  activeKey,
  onSelect,
  onAdd,
  windowWidth,
  floating = true,
}: TabBarViewProps) {
  const { colors, hero, size, scheme } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { showInactiveLabels } = tabLayoutFor(windowWidth, items.length);

  const bar = (
    <View
      accessibilityRole="tabbar"
      style={[
        styles.bar,
        {
          height: size.tabBar,
          borderRadius: 32,
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
        Platform.select({
          ios: {
            shadowColor: scheme === "dark" ? "rgb(0,0,0)" : "rgb(36,53,61)",
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: scheme === "dark" ? 0.45 : 0.16,
            shadowRadius: 28,
          },
          default: { elevation: 8 },
        }),
      ]}
    >
      {items.map((item) => {
        const selected = item.key === activeKey;
        const unread =
          item.badgeCount && item.badgeCount > 0 ? item.badgeCount : 0;
        const fg = selected ? hero.text : colors.textAccent;
        return (
          <Pressable
            key={item.key}
            onPress={() => onSelect(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={
              unread
                ? `${item.accessibilityLabel ?? item.title}, ${unread} unread`
                : (item.accessibilityLabel ?? item.title)
            }
            style={({ pressed }) => [
              styles.tab,
              selected ? styles.tabActive : styles.tabInactive,
              selected && { backgroundColor: hero.bg },
              pressed && pressedStyle.pressed,
            ]}
          >
            <View>
              <Icon name={item.icon} size={20} color={fg} />
              {unread ? (
                <View
                  accessible={false}
                  style={[
                    styles.dot,
                    {
                      backgroundColor: hero.warm,
                      borderColor: selected ? hero.bg : colors.surface,
                    },
                  ]}
                />
              ) : null}
            </View>
            {selected || showInactiveLabels ? (
              <Text
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                style={[
                  styles.label,
                  {
                    color: fg,
                    fontFamily: selected
                      ? fontFamily.bodySemi
                      : fontFamily.bodyMedium,
                  },
                ]}
              >
                {item.title}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
      {onAdd ? (
        <View style={styles.add}>
          <IconButton
            icon="plus"
            onPress={onAdd}
            accessibilityLabel="Add expense"
            variant="warm"
            size={48}
          />
        </View>
      ) : null}
    </View>
  );

  if (!floating) return bar;
  return (
    <View
      pointerEvents="box-none"
      style={[styles.floatingWrap, { bottom: bottom + TAB_BAR_GAP }]}
    >
      {bar}
    </View>
  );
}

const warnedRoutes = new Set<string>();

const TAB_ICONS: Record<string, IconName> = {
  index: "today",
  logs: "history",
  expenses: "receipt",
  settings: "settings",
  today: "today",
  trends: "trends",
  history: "history",
};

export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  onAdd,
}: BottomTabBarProps & { onAdd?: () => void }) {
  const { width } = useWindowDimensions();

  // Expo Router hides a `href: null` tab with display "none" but keeps its route in the state.
  const visible = visibleTabRoutes(state.routes, (route) => {
    const style = StyleSheet.flatten(descriptors[route.key]?.options?.tabBarItemStyle);
    return style?.display === "none";
  });

  const items: TabBarItem[] = visible.map((route) => {
    const options = descriptors[route.key]?.options;
    const badge = options?.tabBarBadge;
    const known = TAB_ICONS[route.name];
    if (!known && __DEV__ && !warnedRoutes.has(route.name)) {
      warnedRoutes.add(route.name);
      console.warn(
        `FloatingTabBar: no icon for route "${route.name}", falling back to "flock"`,
      );
    }
    return {
      key: route.key,
      title: options?.title ?? route.name,
      accessibilityLabel: options?.tabBarAccessibilityLabel,
      icon: known ?? "flock",
      badgeCount:
        typeof badge === "number"
          ? badge
          : badge
            ? Number(badge) || 1
            : undefined,
    };
  });

  return (
    <TabBarView
      items={items}
      activeKey={state.routes[state.index]?.key ?? ""}
      windowWidth={width}
      onAdd={onAdd}
      onSelect={(key) => {
        const route = state.routes.find((r) => r.key === key);
        if (!route) return;
        const event = navigation.emit({
          type: "tabPress",
          target: route.key,
          canPreventDefault: true,
        });
        if (state.routes[state.index]?.key !== key && !event.defaultPrevented) {
          navigation.navigate(route.name, route.params);
        }
      }}
    />
  );
}

const styles = StyleSheet.create({
  floatingWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    paddingHorizontal: 16,
  },
  bar: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    borderWidth: 1,
  },
  tab: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  tabActive: { paddingHorizontal: 16, borderRadius: 24, flexShrink: 1 },
  tabInactive: { flex: 1, minWidth: 44, gap: 6 },
  label: { fontSize: 14, flexShrink: 1 },
  dot: {
    position: "absolute",
    top: -3,
    right: -4,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  add: { marginLeft: 4 },
});
