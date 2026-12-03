import { Redirect } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Card, Chip, IconButton, PrimaryButton, Row, SegmentedControl, StatStrip, TabBarView } from "../../components/ui";
import { useAppearance, useTheme } from "../../providers/ThemeProvider";

type Range = "7d" | "30d" | "90d" | "1y";
type Kind = "expense" | "chore" | "note";

const noop = () => {};

const STEP1_TABS = [
  { key: "index", title: "Flocks", icon: "flock" },
  { key: "logs", title: "Logs", icon: "history" },
  { key: "expenses", title: "Expenses", icon: "receipt" },
  { key: "settings", title: "Settings", icon: "settings", badgeCount: 2 },
] as const;

const STEP2_TABS = [
  { key: "today", title: "Today", icon: "today" },
  { key: "trends", title: "Trends", icon: "trends" },
  { key: "history", title: "History", icon: "history" },
] as const;

export default function UiGallery() {
  if (!__DEV__) return <Redirect href="/" />;
  return <Gallery />;
}

function Gallery() {
  const { colors, hero, type, space } = useTheme();
  const { appearance, setAppearance } = useAppearance();
  const insets = useSafeAreaInsets();
  const [range, setRange] = useState<Range>("7d");
  const [kind, setKind] = useState<Kind>("expense");
  const [chip, setChip] = useState("Feed");
  const [checked, setChecked] = useState(false);
  const [tabA, setTabA] = useState<string>("index");
  const [tabB, setTabB] = useState<string>("today");
  const [tabC, setTabC] = useState<string>("trends");

  const section = (title: string) => <Text style={[type.section, { color: colors.primary }]}>{title}</Text>;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{
        paddingTop: insets.top + 16,
        paddingBottom: insets.bottom + 40,
        paddingHorizontal: space.screenX,
        gap: space.gap * 1.5,
      }}
    >
      <Text style={[type.screenTitle, { color: colors.primary }]}>Component kit</Text>

      {section("Appearance")}
      <View style={styles.wrap}>
        {(["system", "light", "dark"] as const).map((a) => (
          <Chip
            key={a}
            label={a === "system" ? "System" : a === "light" ? "Light" : "Dark"}
            selected={appearance === a}
            onPress={() => void setAppearance(a)}
          />
        ))}
      </View>

      {section("IconButton")}
      <View style={styles.wrap}>
        <IconButton icon="bell" onPress={noop} accessibilityLabel="Notifications, unread" badge />
        <IconButton icon="settings" onPress={noop} accessibilityLabel="Settings" />
        <IconButton icon="plus" onPress={noop} accessibilityLabel="Add" variant="primary" />
        <IconButton icon="plus" onPress={noop} accessibilityLabel="Add" variant="warm" size={48} />
        <View style={[styles.heroSwatch, { backgroundColor: hero.bg }]}>
          <IconButton icon="minus" onPress={noop} accessibilityLabel="One fewer" variant="heroInset" size={56} />
        </View>
      </View>

      {section("StatStrip, hero")}
      <View style={[styles.heroSwatch, styles.heroBlock, { backgroundColor: hero.bg }]}>
        <StatStrip
          variant="hero"
          items={[
            { label: "Yesterday", value: "0" },
            { label: "Average", value: "0.0" },
            { label: "Target", value: "0", tone: "action" },
          ]}
        />
      </View>

      {section("StatStrip, surface")}
      <StatStrip
        variant="surface"
        items={[
          { label: "Week", value: "0" },
          { label: "Month", value: "0" },
          { label: "Total", value: "0" },
        ]}
      />

      {section("SegmentedControl, compact")}
      <SegmentedControl
        accessibilityLabel="Date range"
        options={[
          { value: "7d", label: "7d" },
          { value: "30d", label: "30d" },
          { value: "90d", label: "90d" },
          { value: "1y", label: "1y" },
        ]}
        value={range}
        onChange={setRange}
      />

      {section("SegmentedControl, full")}
      <SegmentedControl
        size="full"
        accessibilityLabel="Entry type"
        options={[
          { value: "expense", label: "Expense" },
          { value: "chore", label: "Chore" },
          { value: "note", label: "Note" },
        ]}
        value={kind}
        onChange={setKind}
      />

      {section("Chip")}
      <View style={styles.wrap}>
        {["Feed", "Bedding", "Health", "Other"].map((c) => (
          <Chip key={c} label={c} selected={chip === c} onPress={() => setChip(c)} />
        ))}
      </View>

      {section("Card and Row")}
      <Card style={styles.rows}>
        <Row
          title="Sample task"
          meta="Morning"
          metaTone="warm"
          onPress={() => setChecked((v) => !v)}
          done={checked}
          toggle
          accessibilityLabel="Toggle sample task"
        />
        <Row title="Accent meta" meta="Evening" />
        <Row title="Muted meta" meta="Weekly" metaTone="muted" />
        <Row title="Done row" meta="Weekly" done divider={false} />
      </Card>
      <Card padded={false}>
        <View style={styles.unpadded}>
          <Text style={[type.body, { color: colors.text }]}>Unpadded card</Text>
        </View>
      </Card>

      {section("Tab bar, four tabs (step 1)")}
      <View style={{ width: 390 }}>
        <TabBarView items={[...STEP1_TABS]} activeKey={tabA} onSelect={setTabA} windowWidth={390} floating={false} />
      </View>

      {section("Tab bar, three tabs + Add, 390 pt")}
      <View style={{ width: 390 }}>
        <TabBarView items={[...STEP2_TABS]} activeKey={tabB} onSelect={setTabB} onAdd={noop} windowWidth={390} floating={false} />
      </View>

      {section("Tab bar, three tabs + Add, 320 pt")}
      <View style={{ width: 320 }}>
        <TabBarView items={[...STEP2_TABS]} activeKey={tabC} onSelect={setTabC} onAdd={noop} windowWidth={320} floating={false} />
      </View>

      {section("PrimaryButton")}
      <PrimaryButton label="Action (one per screen)" onPress={noop} />
      <PrimaryButton label="Primary tone" tone="primary" onPress={noop} />
      <PrimaryButton label="Disabled" onPress={noop} disabled />
      <PrimaryButton label="Loading" onPress={noop} loading />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  heroSwatch: { borderRadius: 28, padding: 8 },
  heroBlock: { padding: 20 },
  rows: { paddingVertical: 0 },
  unpadded: { padding: 20 },
});
