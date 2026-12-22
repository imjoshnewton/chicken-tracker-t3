import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import {
  addDaysDateOnly,
  addMonthsToMonth,
  dailyTarget,
  dateOnlyToLocalDate,
  flockBirds,
  monthOfDateOnly,
  monthStartDateOnly,
  utcTimestamp,
  type DateOnly,
} from "@flocknerd/shared";
import { Redirect } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  BarRow,
  Card,
  Chip,
  ChoiceList,
  ChoreCheckbox,
  IconButton,
  PillButton,
  PrimaryButton,
  PushedHeader,
  Row,
  ScreenColumn,
  ScreenHeader,
  SectionHeader,
  SegmentedControl,
  Sheet,
  StateCard,
  StatStrip,
  TabBarView,
  UndoToast,
  type SheetHandle,
} from "../../components/ui";
import { ExpenseForm } from "../../components/sheets/AddSheet";
import { DetailsForm, type Draft as DetailsDraft } from "../../components/sheets/LogDetailsSheet";
import { ChoresCard } from "../../components/today/ChoresCard";
import { CountPadSheet } from "../../components/today/CountPadSheet";
import { EggHero } from "../../components/today/EggHero";
import { TodayHeader } from "../../components/today/TodayHeader";
import { WeekCard } from "../../components/today/WeekCard";
import { HistoryRow } from "../../components/history/HistoryRow";
import { MonthStrip } from "../../components/history/MonthStrip";
import { WeekSection } from "../../components/history/WeekSection";
import { BreedRates } from "../../components/trends/BreedRates";
import { TrendBars } from "../../components/trends/TrendBars";
import { TrendChart } from "../../components/trends/TrendChart";
import { Column, Columns } from "../../components/wide/Columns";
import { SpendingCard } from "../../components/wide/SpendingCard";
import { StatTiles } from "../../components/wide/StatTiles";
import { WideHeader } from "../../components/wide/WideHeader";
import type { TrendBar } from "../../lib/trends";
import type { SpendingRow as WideSpendingRow, Tile as WideTile } from "../../lib/wide";
import { TrendStats } from "../../components/trends/TrendStats";
import { BreedList } from "../../components/flock/BreedList";
import { ChoreList } from "../../components/flock/ChoreList";
import { SummaryLink } from "../../components/flock/SummaryLink";
import { NotificationRow } from "../../components/notifications/NotificationRow";
import { ProfileCard } from "../../components/settings/ProfileCard";
import { SettingsRow } from "../../components/settings/SettingsRow";
import { MonthStepper } from "../../components/summary/MonthStepper";
import { SummaryHero } from "../../components/summary/SummaryHero";
import { useToday } from "../../hooks/useToday";
import { flockBreedRows, flockStripItems, recurringChores, summaryLinkView, type FlockBreed } from "../../lib/flock";
import { formatPerDay } from "../../lib/money";
import { groupNotifications, type NotificationItem } from "../../lib/notifications";
import {
  monthStepper,
  spendingRows,
  spendingTotal,
  summaryBreedRows,
  summaryHeadline,
  summaryStripItems,
  type MonthSummary,
} from "../../lib/summary";
import {
  entryKey,
  groupByWeek,
  historyRowView,
  monthStrip,
  monthStripValues,
  type HistoryEntry,
  type HistoryFilter,
} from "../../lib/history";
import {
  TRENDS_RANGE_OPTIONS,
  breedRateA11yLabel,
  breedRateRows,
  buildTrendBars,
  trendChartA11y,
  trendStats,
  trendsAxisLabels,
  trendsSummary,
  trendsWindow,
  type BreedInfo,
  type TrendsRange,
} from "../../lib/trends";
import { emptyExpenseDraft, type ExpenseDraft } from "../../lib/addDraft";
import type { CompletionState } from "../../lib/choreCompletions";
import { logStatus } from "../../lib/logStatus";
import {
  buildDailySeries,
  buildWeekChart,
  choresForToday,
  weekPercent,
  type ChoreTask,
} from "../../lib/today";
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

function Preview({
  width,
  children,
}: {
  width: number;
  children: React.ReactNode;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{ width, paddingHorizontal: 16 }}>{children}</View>
    </ScrollView>
  );
}

function Gallery() {
  const { colors, hero, type, space } = useTheme();
  const { appearance, setAppearance } = useAppearance();
  const insets = useSafeAreaInsets();
  const [range, setRange] = useState<Range>("7d");
  const [kind, setKind] = useState<Kind>("expense");
  const [period, setPeriod] = useState<"week" | "month" | "year">("week");
  const [chip, setChip] = useState("Feed");
  const [checked, setChecked] = useState(false);
  const [tabA, setTabA] = useState<string>("index");
  const [tabB, setTabB] = useState<string>("today");
  const [tabD, setTabD] = useState<string>("expenses");
  const [tabC, setTabC] = useState<string>("trends");
  const sheetRef = useRef<SheetHandle>(null);
  const [busy, setBusy] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [chore, setChore] = useState(false);

  const section = (title: string) => (
    <Text style={[type.section, { color: colors.primary }]}>{title}</Text>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 40,
          paddingHorizontal: space.screenX,
          gap: space.gap * 1.5,
        }}
      >
        <ScreenColumn style={{ gap: space.gap * 1.5 }}>
          <Text style={[type.screenTitle, { color: colors.primary }]}>
            Component kit
          </Text>

          {section("Appearance")}
          <View style={styles.wrap}>
            {(["system", "light", "dark"] as const).map((a) => (
              <Chip
                key={a}
                label={
                  a === "system" ? "System" : a === "light" ? "Light" : "Dark"
                }
                selected={appearance === a}
                onPress={() => void setAppearance(a)}
              />
            ))}
          </View>

          <TodayKit section={section} />

          <TrendsHistoryKit section={section} />

          <FlockSettingsKit section={section} />

          <FlockScreensKit section={section} />

          <WideKit section={section} />

          {section("IconButton")}
          <View style={styles.wrap}>
            <IconButton
              icon="bell"
              onPress={noop}
              accessibilityLabel="Notifications, unread"
              badge
            />
            <IconButton
              icon="settings"
              onPress={noop}
              accessibilityLabel="Settings"
            />
            <IconButton
              icon="plus"
              onPress={noop}
              accessibilityLabel="Add"
              variant="primary"
            />
            <IconButton
              icon="plus"
              onPress={noop}
              accessibilityLabel="Add"
              variant="warm"
              size={48}
            />
            <IconButton
              icon="calendar"
              onPress={noop}
              accessibilityLabel="Calendar"
            />
            <IconButton
              icon="user"
              onPress={noop}
              accessibilityLabel="Account"
            />
            <IconButton
              icon="trash"
              onPress={noop}
              accessibilityLabel="Delete, disabled"
              disabled
            />
            <View style={[styles.heroSwatch, { backgroundColor: hero.bg }]}>
              <IconButton
                icon="minus"
                onPress={noop}
                accessibilityLabel="One fewer"
                variant="heroInset"
                size={56}
              />
            </View>
          </View>

          {section("StatStrip, hero")}
          <View
            style={[
              styles.heroSwatch,
              styles.heroBlock,
              { backgroundColor: hero.bg },
            ]}
          >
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

          {section("SegmentedControl, fit (44 pt target: check in the Accessibility Inspector)")}
          <SegmentedControl
            size="fit"
            accessibilityLabel="Period"
            options={[
              { value: "week", label: "Week" },
              { value: "month", label: "Month" },
              { value: "year", label: "Year", accessibilityLabel: "This year" },
            ]}
            value={period}
            onChange={setPeriod}
          />

          {section("ScreenHeader, long title with a control (try 320 pt and large text)")}
          <ScreenHeader
            title="Trends for a flock with a very long name"
            subtitle="Last 30 days"
            onSubtitlePress={() => {}}
            subtitleLabel="Change period"
            right={
              <SegmentedControl
                size="fit"
                accessibilityLabel="Range"
                options={[
                  { value: "week", label: "Week" },
                  { value: "month", label: "Month" },
                  { value: "year", label: "Year" },
                ]}
                value={period}
                onChange={setPeriod}
              />
            }
          />

          {section("StateCard")}
          <StateCard message="Couldn't load your flocks." actionLabel="Try again" onAction={() => {}} />
          <StateCard message="Loading your flocks." loading />
          <StateCard
            title="Add your first flock"
            message="Add a flock to start logging eggs and chores."
            actionLabel="Add a flock"
            actionTone="action"
            onAction={() => {}}
          />

          {section("Chip")}
          <View style={styles.wrap}>
            {["Feed", "Bedding", "Health", "Other"].map((c) => (
              <Chip
                key={c}
                label={c}
                selected={chip === c}
                onPress={() => setChip(c)}
              />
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
              <Text style={[type.body, { color: colors.text }]}>
                Unpadded card
              </Text>
            </View>
          </Card>

          {section("Tab bar, four tabs (step 1), 390 pt")}
          <Preview width={390}>
            <TabBarView
              items={[...STEP1_TABS]}
              activeKey={tabA}
              onSelect={setTabA}
              windowWidth={390}
              floating={false}
            />
          </Preview>

          {section("Tab bar, four tabs (step 1), 320 pt")}
          <Preview width={320}>
            <TabBarView
              items={[...STEP1_TABS]}
              activeKey={tabD}
              onSelect={setTabD}
              windowWidth={320}
              floating={false}
            />
          </Preview>

          {section("Tab bar, three tabs + Add, 390 pt")}
          <Preview width={390}>
            <TabBarView
              items={[...STEP2_TABS]}
              activeKey={tabB}
              onSelect={setTabB}
              onAdd={noop}
              windowWidth={390}
              floating={false}
            />
          </Preview>

          {section("Tab bar, three tabs + Add, 320 pt")}
          <Preview width={320}>
            <TabBarView
              items={[...STEP2_TABS]}
              activeKey={tabC}
              onSelect={setTabC}
              onAdd={noop}
              windowWidth={320}
              floating={false}
            />
          </Preview>

          {section("PrimaryButton")}
          <PrimaryButton label="Action (one per screen)" onPress={noop} />
          <PrimaryButton label="Primary tone" tone="primary" onPress={noop} />
          <PrimaryButton label="Disabled" onPress={noop} disabled />
          <PrimaryButton label="Loading" onPress={noop} loading />

          {section("ChoreCheckbox")}
          <View style={styles.wrap}>
            <ChoreCheckbox
              checked={chore}
              onPress={() => setChore((v) => !v)}
              accessibilityLabel="Open chore, tap to toggle"
            />
            <ChoreCheckbox
              checked
              onPress={noop}
              accessibilityLabel="Checked chore"
            />
            <ChoreCheckbox
              checked={false}
              onPress={noop}
              accessibilityLabel="Disabled open chore"
              disabled
            />
            <ChoreCheckbox
              checked
              onPress={noop}
              accessibilityLabel="Disabled checked chore"
              disabled
            />
          </View>

          {section("Sheet and UndoToast")}
          <PrimaryButton
            label="Sheet"
            tone="primary"
            onPress={() => sheetRef.current?.present()}
          />
          <Chip
            label={toastVisible ? "Hide undo toast" : "Show undo toast"}
            selected={toastVisible}
            onPress={() => setToastVisible((v) => !v)}
          />
        </ScreenColumn>
      </ScrollView>
      <UndoToast
        message="Marked done"
        visible={toastVisible}
        onUndo={() => setToastVisible(false)}
      />
      <Sheet
        ref={sheetRef}
        title="Demo sheet"
        busy={busy}
        onDismiss={() => setBusy(false)}
      >
        <Text style={[type.body, { color: colors.text }]}>
          While Busy is on, the close button, backdrop, swipe down and Android
          back are all blocked.
        </Text>
        <Chip
          label={busy ? "Busy: on" : "Busy: off"}
          selected={busy}
          onPress={() => setBusy((v) => !v)}
        />
        <PrimaryButton
          label="Dismiss from code"
          tone="primary"
          onPress={() => sheetRef.current?.dismiss()}
        />
      </Sheet>
    </View>
  );
}

/** A UTC timestamp for local noon on `day`, the shape chores arrive in from the server. */
const noonOn = (day: DateOnly) => {
  const d = dateOnlyToLocalDate(day);
  d.setHours(12);
  return utcTimestamp(d);
};

/**
 * The Today screen's pieces and the Add / details / count sheets' forms with fixture props.
 * Nothing here touches the network or the current-flock context.
 */
function TodayKit({ section }: { section(title: string): React.ReactNode }) {
  const today = useToday();
  const [narrow, setNarrow] = useState(false);
  const [count, setCount] = useState(6);
  const [choreStates, setChoreStates] = useState<Record<string, CompletionState>>({ k3: "undoable" });
  const pad = useRef<SheetHandle>(null);
  const addRef = useRef<SheetHandle>(null);
  const detailsRef = useRef<SheetHandle>(null);
  const [expense, setExpense] = useState<ExpenseDraft>(() => emptyExpenseDraft("gallery"));
  const [expensePicker, setExpensePicker] = useState(false);
  const [details, setDetails] = useState<DetailsDraft>({ count: 6, date: today, breedId: null, notes: "" });
  const [detailsPicker, setDetailsPicker] = useState(false);

  const tasks: ChoreTask[] = [
    { id: "k1", title: "Overdue chore", dueDate: noonOn(addDaysDateOnly(today, -2)), recurrence: null, completed: false, completedAt: null },
    { id: "k2", title: "Daily chore", dueDate: noonOn(today), recurrence: "daily", completed: false, completedAt: null },
    { id: "k3", title: "Ticked, can undo", dueDate: noonOn(today), recurrence: "weekly", completed: false, completedAt: null },
    { id: "k4", title: "Done chore", dueDate: noonOn(today), recurrence: null, completed: true, completedAt: noonOn(today) },
  ];
  const series = buildDailySeries(
    [5, 7, 6, 8, 7, 6, 0].flatMap((total, i) => (i === 2 ? [] : [{ date: addDaysDateOnly(today, i - 7), total }])),
    today,
    8,
  );
  const base = { flockId: "gallery", today, count, justLogged: null };
  const readouts = { yesterday: 6, average: 5.6, target: 8 };
  const breeds = [
    { id: "b1", name: null, breed: "Breed one" },
    { id: "b2", name: "Named breed", breed: "Breed two" },
  ];

  return (
    <View style={[styles.kit, narrow && styles.narrow]}>
      {section("Today (fixtures)")}
      <View style={styles.wrap}>
        <Chip label={narrow ? "320 pt: on" : "320 pt: off"} selected={narrow} onPress={() => setNarrow((v) => !v)} />
      </View>
      <TodayHeader
        today={today}
        flockName="Sample flock"
        unreadCount={2}
        initial="S"
        onFlockPress={noop}
        onBellPress={noop}
        onAvatarPress={noop}
      />
      <EggHero
        count={count}
        eggs={count}
        justLogged={false}
        onChange={setCount}
        onOpenPad={() => pad.current?.present()}
        readouts={readouts}
        status={logStatus({ ...base, todayTotal: 0, todayHasLogs: false })}
        onLog={noop}
        logging={false}
        onAddDetails={() => {
          setDetails({ count, date: today, breedId: null, notes: "" });
          detailsRef.current?.present();
        }}
      />
      <ChoresCard
        items={choresForToday(tasks, today)}
        states={choreStates}
        onToggle={(t) =>
          setChoreStates((s) => {
            const next = { ...s };
            if (next[t.id]) delete next[t.id];
            else next[t.id] = "undoable";
            return next;
          })
        }
        onOpen={noop}
      />
      <WeekCard bars={buildWeekChart(series, count, 8)} percent={weekPercent(series, Array(7).fill(8))} />
      <PrimaryButton label="Add sheet (expense form)" tone="primary" onPress={() => addRef.current?.present()} />

      {section("EggHero, logged just now")}
      <EggHero
        count={0}
        eggs={7}
        justLogged
        onChange={noop}
        onOpenPad={noop}
        readouts={readouts}
        status={logStatus({
          ...base,
          count: 0,
          todayTotal: 7,
          todayHasLogs: true,
          justLogged: { flockId: "gallery", date: today, count: 7, totalAfter: 7 },
        })}
        onLog={noop}
        logging={false}
        onAddDetails={noop}
      />
      {section("EggHero, saving")}
      <EggHero
        count={count}
        eggs={count}
        justLogged={false}
        onChange={noop}
        onOpenPad={noop}
        readouts={{ ...readouts, target: null }}
        status={logStatus({ ...base, todayTotal: 0, todayHasLogs: false })}
        onLog={noop}
        logging
        onAddDetails={noop}
      />

      <CountPadSheet ref={pad} value={count} onSubmit={setCount} />
      <Sheet ref={addRef} title="Add to Sample flock" onDismiss={() => setExpensePicker(false)}>
        <ExpenseForm
          draft={expense}
          today={today}
          saving={false}
          showPicker={expensePicker}
          onPatch={(p) => setExpense((d) => ({ ...d, ...p }))}
          onTogglePicker={(open) => setExpensePicker((v) => open ?? !v)}
          onSave={() => addRef.current?.dismiss()}
          TextInputComponent={BottomSheetTextInput}
        />
      </Sheet>
      <Sheet ref={detailsRef} title="Add details" onDismiss={() => setDetailsPicker(false)}>
        <DetailsForm
          draft={details}
          today={today}
          breeds={breeds}
          saving={false}
          showPicker={detailsPicker}
          onCount={(n) => setDetails((d) => ({ ...d, count: Math.max(0, Math.min(999, n)) }))}
          onDate={(date) => setDetails((d) => ({ ...d, date }))}
          onTogglePicker={(open) => setDetailsPicker((v) => open ?? !v)}
          onBreed={(breedId) => setDetails((d) => ({ ...d, breedId }))}
          onNotes={(notes) => setDetails((d) => ({ ...d, notes }))}
          onSave={() => detailsRef.current?.dismiss()}
        />
      </Sheet>
    </View>
  );
}

const KIT_CHOICES = [
  { value: "f1", label: "Flock one", meta: "16 hens" },
  { value: "f2", label: "Flock two with a much longer name", meta: "4 hens" },
  { value: "f3", label: "Flock three" },
];

/**
 * Step 4 kit pieces (Flock, Summary, Notifications, Settings) with fixture props.
 * Pills and the section action should read 44 pt in the Accessibility Inspector.
 */
function FlockSettingsKit({ section }: { section(title: string): React.ReactNode }) {
  const { colors } = useTheme();
  const choiceRef = useRef<SheetHandle>(null);
  const [choice, setChoice] = useState<string | null>("f1");
  const [busyValue, setBusyValue] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const choose = (value: string) => {
    if (busyValue !== null || value === choice) return;
    setBusyValue(value);
    timer.current = setTimeout(() => {
      setChoice(value);
      setBusyValue(null);
    }, 1500);
  };

  return (
    <View style={styles.kit}>
      {section("PushedHeader, long title with an Edit pill, 320 pt")}
      <Preview width={320}>
        <PushedHeader
          title="A flock with a very long name that wraps onto a second line"
          onBack={noop}
          right={<PillButton label="Edit" accessibilityLabel="Edit flock" onPress={noop} />}
        />
      </Preview>
      <PushedHeader title="Settings" onBack={noop} />
      <PushedHeader
        title="Month name 2026"
        onBack={noop}
        right={<IconButton icon="share" onPress={noop} accessibilityLabel="Share summary" iconSize={18} />}
      />

      {section("PillButton, md surface and sm muted (44 pt targets)")}
      <View style={styles.wrap}>
        <PillButton label="Edit" onPress={noop} />
        <PillButton label="View" tone="muted" size="sm" accessibilityLabel="View summary" onPress={noop} />
        <PillButton label="View" tone="muted" size="sm" disabled onPress={noop} />
      </View>

      {section("SectionHeader, with note and with action")}
      <SectionHeader title="Spending" note="$40 total" />
      <SectionHeader
        title="Notifications"
        action={{ label: "Mark all read", accessibilityLabel: "Mark all notifications read", onPress: noop }}
      />
      <SectionHeader title="No note" note={null} />

      {section("StatStrip, card")}
      <StatStrip
        variant="card"
        items={[
          { label: "Best day", value: "9" },
          { label: "Days logged", value: "3 of 3" },
          { label: "Per dozen", value: "$2.10", tone: "action" },
        ]}
      />

      {section("BarRow")}
      <Card padded={false} style={styles.barCard}>
        <BarRow label="Category one" value="$30" ratio={0.75} color={colors.warm} divider accessibilityLabel="Category one, $30" />
        <BarRow
          label="A category with a long name that wraps"
          value="$10"
          ratio={0.25}
          color={colors.warmSoft}
          divider
          accessibilityLabel="A category with a long name that wraps, $10"
        />
        <BarRow label="Out of range" value="0" ratio={Number.NaN} color={colors.chartMid} divider={false} accessibilityLabel="Out of range, 0" />
      </Card>

      {section("ChoiceList in a Sheet (tap a row: busy for 1.5 s)")}
      <PrimaryButton label="Open choice sheet" tone="primary" onPress={() => choiceRef.current?.present()} />
      <Sheet
        ref={choiceRef}
        title="Default flock"
        busy={busyValue !== null}
        onDismiss={() => {
          if (timer.current) clearTimeout(timer.current);
          setBusyValue(null);
        }}
      >
        <ChoiceList options={KIT_CHOICES} selected={choice} busyValue={busyValue} onSelect={choose} />
      </Sheet>
      {section("ChoiceList, busy row inline")}
      <Card padded={false} style={styles.barCard}>
        <ChoiceList options={KIT_CHOICES} selected="f1" busyValue="f2" onSelect={noop} />
      </Card>
    </View>
  );
}


const KIT_FLOCK_BREEDS: FlockBreed[] = [
  { id: "b1", name: null, breed: "Breed one", description: null, count: 6, averageProduction: 0.8, imageUrl: null, deleted: false },
  {
    id: "b2",
    name: "A named breed with a much longer name",
    breed: "Breed two",
    description: null,
    count: 1,
    averageProduction: 0.7,
    imageUrl: "file:///not-displayable.jpg",
    deleted: false,
  },
  { id: "b3", name: null, breed: "Breed three", description: null, count: 5, averageProduction: 0.6, imageUrl: null, deleted: false },
];

/**
 * The Flock, Summary, Notifications and Settings screens' pieces with fixture props, laid out as the screens lay
 * them out. Nothing here touches the network or the current-flock context.
 */
function FlockScreensKit({ section }: { section(title: string): React.ReactNode }) {
  const { colors, hero } = useTheme();
  const today = useToday();
  const [narrow, setNarrow] = useState(false);
  const current = monthOfDateOnly(today);
  const [month, setMonth] = useState(() => addMonthsToMonth(current, -1));
  const shown = month > current ? current : month;

  const from = monthStartDateOnly(shown);
  const days = shown === current ? Number(today.slice(8, 10)) : 30;
  const daily = Array.from({ length: days }, (_, i) => ({ date: addDaysDateOnly(from, i), total: 5 + ((i * 5) % 6) }));
  const totalEggs = daily.reduce((n, d) => n + d.total, 0);
  const summary: MonthSummary = {
    month: shown,
    from,
    to: addDaysDateOnly(from, days),
    days,
    daysInMonth: days,
    totalEggs,
    avgPerDay: totalEggs / days,
    daysLogged: days - 1,
    bestDay: { date: addDaysDateOnly(from, 1), total: 10 },
    daily,
    breedTotals: [
      { breedId: "b1", total: Math.round(totalEggs * 0.5) },
      { breedId: "b2", total: Math.round(totalEggs * 0.1) },
      { breedId: "b3", total: Math.round(totalEggs * 0.35) },
      { breedId: null, total: Math.round(totalEggs * 0.05) },
    ],
    expensesByCategory: [
      { category: "feed", total: 42 },
      { category: "suplements", total: 12 },
      { category: "medication", total: 9 },
    ],
    totalSpent: 63,
    perDozen: 63 / (totalEggs / 12),
  };
  const breedInfo: BreedInfo[] = KIT_FLOCK_BREEDS.map((b) => ({
    id: b.id,
    label: b.name ?? b.breed,
    count: b.count,
    averageProduction: b.averageProduction,
    deleted: b.deleted,
  }));
  const target = dailyTarget(breedInfo);
  const breedColors = [colors.primary, colors.chartMid, colors.chartSoft];
  const spendingColors = { warm: hero.warm, warmSoft: colors.warmSoft };
  let position = 0;

  const ago = (minutes: number) => utcTimestamp(new Date(Date.now() - minutes * 60_000));
  const notifications: NotificationItem[] = [
    {
      id: "n1",
      title: "Monthly summary",
      message: "Your flock laid 180 eggs last month.",
      date: ago(30),
      read: false,
      link: "/app/flocks/gallery/summary?month=11&year=2026",
      action: "View",
    },
    { id: "n2", title: "Unread with no link", message: "Tap the row to mark it read.", date: ago(60), read: false, link: "", action: "" },
    { id: "n3", title: "Read notification", message: "A longer message that wraps onto a second line at 320 pt.", date: ago(60 * 50), read: true, link: "/app/history", action: "" },
  ];
  const groups = groupNotifications(notifications, today);

  return (
    <View style={[styles.kit, narrow && styles.narrow]}>
      {section("Flock, Summary, Notifications & Settings (fixtures)")}
      <View style={styles.wrap}>
        <Chip label={narrow ? "320 pt: on" : "320 pt: off"} selected={narrow} onPress={() => setNarrow((v) => !v)} />
      </View>

      {section("Flock")}
      <StatStrip variant="card" items={flockStripItems(KIT_FLOCK_BREEDS, "2026-06-15", 40)} />
      <View style={styles.section}>
        <SectionHeader title="Breeds" action={{ label: "Add breed", onPress: noop }} />
        <BreedList rows={flockBreedRows(KIT_FLOCK_BREEDS, summary.breedTotals, days)} onPress={noop} />
      </View>
      <BreedList rows={flockBreedRows(KIT_FLOCK_BREEDS, null, days)} onPress={noop} />
      <View style={styles.section}>
        <SectionHeader title="Recurring chores" />
        <ChoreList
          chores={recurringChores([
            { id: "c1", title: "Daily chore", recurrence: "daily", completed: false, dueDate: null },
            { id: "c2", title: "Weekly chore with a longer title that wraps", recurrence: "weekly", completed: false, dueDate: null },
            { id: "c3", title: "Pending completion (disabled)", recurrence: "monthly", completed: false, dueDate: null },
          ])}
          isEditable={(id) => id !== "c3"}
          onPress={noop}
        />
      </View>
      <SummaryLink view={summaryLinkView(current, { totalEggs: 20, totalSpent: 9 })} onPress={noop} />
      <SummaryLink view={summaryLinkView(current, null)} onPress={noop} />

      {section("Summary")}
      <MonthStepper stepper={monthStepper(shown, today)} onChange={setMonth} />
      <SummaryHero headline={summaryHeadline(summary, "Sample flock", target)} />
      <StatStrip variant="card" items={summaryStripItems(summary)} />
      <View style={styles.section}>
        <SectionHeader title="Spending" note={spendingTotal(summary)} />
        <Card padded={false} style={styles.barCard}>
          {spendingRows(summary).map((row, i, all) => (
            <BarRow
              key={row.key}
              label={row.label}
              value={row.value}
              ratio={row.ratio}
              color={spendingColors[row.tone]}
              divider={i < all.length - 1}
              accessibilityLabel={row.accessibilityLabel}
            />
          ))}
        </Card>
      </View>
      <View style={styles.section}>
        <SectionHeader title="By breed" note="eggs a day" />
        <Card padded={false} style={styles.barCard}>
          {summaryBreedRows(summary, breedInfo).map((row, i, all) => (
            <BarRow
              key={row.key}
              label={row.label}
              value={formatPerDay(row.perDay)}
              ratio={row.ratio}
              color={row.tone === "unattributed" ? colors.sage : breedColors[position++ % breedColors.length]!}
              divider={i < all.length - 1}
              accessibilityLabel={breedRateA11yLabel(row)}
            />
          ))}
        </Card>
      </View>
      <PrimaryButton label="Share summary" onPress={noop} />

      {section("Notifications")}
      {groups.map((group) => (
        <View key={group.key} style={styles.section}>
          <SectionHeader title={group.title} note={group.unreadLabel} />
          <Card padded={false} style={styles.barCard}>
            {group.rows.map((row, i) => (
              <NotificationRow
                key={row.id}
                view={row}
                divider={i < group.rows.length - 1}
                marking={false}
                onView={noop}
                onMarkRead={noop}
              />
            ))}
          </Card>
        </View>
      ))}

      {section("Settings")}
      <ProfileCard name="Sample user" initial="S" method="Signed in with email" />
      <View style={styles.section}>
        <SectionHeader title="Flock" />
        <Card padded={false} style={styles.barCard}>
          <SettingsRow title="Default flock" subtitle="Opens on the Today screen" value="Sample flock" onPress={noop} />
        </Card>
      </View>
      <View style={styles.section}>
        <SectionHeader title="App" />
        <Card padded={false} style={styles.barCard}>
          <SettingsRow title="Appearance" value="System" onPress={noop} divider />
          <SettingsRow title="Privacy policy" onPress={noop} divider />
          <SettingsRow title="Version" value="1.0.0" valueTone="muted" />
        </Card>
      </View>
    </View>
  );
}

const WIDE_TILES: WideTile[] = [
  { key: "perDozen", label: "Per dozen", value: "$4.20", sub: "Last 30 days", variant: "hero" },
  { key: "spent", label: "Spent", value: "$71", sub: "Last 30 days", variant: "plain", valueTone: "warm" },
  { key: "layRate", label: "Lay rate", value: "82%", sub: "Per bird a day", variant: "plain", valueTone: "primary" },
  { key: "bestDay", label: "Best day", value: "11", sub: "Tue 4 Nov", variant: "plain", valueTone: "primary" },
];

const WIDE_SPENDING: WideSpendingRow[] = [
  { key: "feed", label: "Feed", value: "$54", ratio: 0.76, tone: "warm" },
  { key: "supplements", label: "Supplements", value: "$12", ratio: 0.17, tone: "primary" },
  { key: "bedding", label: "Bedding", value: "$5", ratio: 0.07, tone: "alt" },
];

const WIDE_BARS: TrendBar[] = Array.from({ length: 30 }, (_, i) => {
  const value = i % 9 === 4 ? 0 : 5 + ((i * 5) % 7);
  const day = `2026-11-${String(i + 1).padStart(2, "0")}` as DateOnly;
  return { start: day, end: day, value, heightRatio: value / 11, best: value === 11 };
});

/** The wide layout kit: header, columns, stat tiles, spending card and the shared trend bars. */
function WideKit({ section }: { section(title: string): React.ReactNode }) {
  return (
    <View style={styles.kit}>
      {section("Wide: header with two actions")}
      <WideHeader
        title="Today"
        subtitle="Thursday 3 December"
        actions={
          <>
            <PillButton label="Edit flock" onPress={noop} />
            <PillButton label="Share" onPress={noop} />
          </>
        }
      />

      {section("Wide: three tiles, 380 pt and 800 pt")}
      <View style={{ width: 380 }}>
        <StatTiles tiles={WIDE_TILES.slice(0, 3)} />
      </View>
      <View style={{ width: 800 }}>
        <StatTiles tiles={WIDE_TILES.slice(0, 3)} />
      </View>

      {section("Wide: four tiles, 380 pt and 800 pt")}
      <View style={{ width: 380 }}>
        <StatTiles tiles={WIDE_TILES} />
      </View>
      <View style={{ width: 800 }}>
        <StatTiles tiles={WIDE_TILES} />
      </View>

      {section("Wide: spending, three rows and none")}
      <View style={{ width: 380 }}>
        <SpendingCard rows={WIDE_SPENDING} total="$71 total" />
      </View>
      <View style={{ width: 380 }}>
        <SpendingCard rows={[]} total={null} />
      </View>

      {section("Wide: columns, 800 pt")}
      <View style={{ width: 800 }}>
        <Columns>
          <Column basis={320}>
            <SpendingCard rows={WIDE_SPENDING} total="$71 total" />
          </Column>
          <Column basis={320}>
            <SpendingCard rows={[]} total={null} />
          </Column>
        </Columns>
      </View>

      {section("Wide: trend bars at 30 points")}
      <View style={{ width: 380 }}>
        <Card>
          <TrendBars
            bars={WIDE_BARS}
            targetRatio={0.6}
            fromLabel="Nov 1"
            toLabel="Nov 30"
            a11y={{ label: "Eggs a day, last 30 days", value: "Best day 11 eggs" }}
          />
        </Card>
      </View>
    </View>
  );
}

const KIT_BREEDS: BreedInfo[] = [
  { id: "b1", label: "Breed one", count: 6, averageProduction: 0.8, deleted: false },
  { id: "b2", label: "Breed two with a much longer name", count: 5, averageProduction: 0.7, deleted: false },
  { id: "b3", label: "Breed three", count: 5, averageProduction: 0.6, deleted: false },
];

/**
 * The Trends and History screens' pieces with fixture props, at every range and filter.
 * Nothing here touches the network or the current-flock context.
 */
function TrendsHistoryKit({ section }: { section(title: string): React.ReactNode }) {
  const today = useToday();
  const [narrow, setNarrow] = useState(false);
  const [range, setRange] = useState<TrendsRange>("30d");
  const [filter, setFilter] = useState<HistoryFilter>("all");

  const w = trendsWindow(range, today);
  const totals = Array.from({ length: w.days }, (_, i) => ({
    date: addDaysDateOnly(w.from, i),
    total: i % 11 === 4 ? 0 : 6 + ((i * 7) % 6),
  }));
  const summary = trendsSummary(totals, w);
  const target = dailyTarget(KIT_BREEDS);
  const birds = flockBirds(KIT_BREEDS);
  const { bars, targetRatio } = buildTrendBars(totals, w, target, summary.bestDay?.date ?? null);
  const { fromLabel, toLabel } = trendsAxisLabels(range, w);
  const expenses = [
    { category: "feed", total: 54 },
    { category: "suplements", total: 17 },
  ];
  const rates = [
    { breedId: "b1", total: summary.total * 0.4 },
    { breedId: "b2", total: summary.total * 0.33 },
    { breedId: "b3", total: summary.total * 0.25 },
    { breedId: null, total: summary.total * 0.02 },
  ];
  const emptyWindow = trendsWindow("7d", today);
  const emptySummary = trendsSummary([], emptyWindow);

  const entries: HistoryEntry[] = [];
  for (let i = 0; i < 12; i++) {
    const date = addDaysDateOnly(today, -i);
    if (filter !== "expenses") {
      entries.push({ kind: "egg", id: `e${i}`, date, count: 5 + (i % 4), breedId: i % 3 === 0 ? "b2" : null, notes: null });
    }
    if (filter !== "eggs" && i % 4 === 1) {
      entries.push({
        kind: "expense",
        id: `x${i}`,
        date,
        amount: 12.5 + i * 3,
        category: i % 8 === 1 ? "feed" : "suplements",
        memo: i === 1 ? "A long expense memo that should truncate" : null,
      });
    }
  }
  const groups = groupByWeek(entries, today, null);
  const renderRow = (e: HistoryEntry, last: boolean) => (
    <HistoryRow
      key={entryKey(e)}
      view={historyRowView(e, KIT_BREEDS)}
      divider={!last}
      deleting={e.id === "e2"}
      editBusy={false}
      onDelete={noop}
      onEdit={noop}
    />
  );
  const month = monthStrip(today);
  const strip = monthStripValues(
    month.label,
    totals.slice(-20),
    expenses,
  );

  return (
    <View style={[styles.kit, narrow && styles.narrow]}>
      {section("Trends & History (fixtures)")}
      <View style={styles.wrap}>
        <Chip label={narrow ? "320 pt: on" : "320 pt: off"} selected={narrow} onPress={() => setNarrow((v) => !v)} />
      </View>
      <ScreenHeader
        title="Trends"
        subtitle={`Sample flock · ${birds} hens`}
        onSubtitlePress={noop}
        subtitleLabel="Sample flock"
        right={
          <SegmentedControl
            size="compact"
            accessibilityLabel="Range"
            options={TRENDS_RANGE_OPTIONS}
            value={range}
            onChange={setRange}
          />
        }
      />
      <TrendChart
        summary={summary}
        bars={bars}
        targetRatio={targetRatio}
        target={target}
        fromLabel={fromLabel}
        toLabel={toLabel}
        a11y={trendChartA11y(range, summary, target)}
      />
      <TrendStats {...trendStats(summary, expenses, birds)} />
      <BreedRates rows={breedRateRows(rates, KIT_BREEDS, w.days)} />

      {section("Trends, no eggs and no breeds")}
      <TrendChart
        summary={emptySummary}
        bars={buildTrendBars([], emptyWindow, null, null).bars}
        targetRatio={null}
        target={null}
        fromLabel={trendsAxisLabels("7d", emptyWindow).fromLabel}
        toLabel={trendsAxisLabels("7d", emptyWindow).toLabel}
        a11y={trendChartA11y("7d", emptySummary, null)}
      />
      <TrendStats {...trendStats(emptySummary, [], 0)} />
      <BreedRates rows={[]} />
      <StateCard
        title="Add your first flock"
        message="Add a flock to see how your hens are laying."
        actionLabel="Add a flock"
        onAction={noop}
      />

      {section("History")}
      <ScreenHeader
        title="History"
        subtitle="Sample flock"
        onSubtitlePress={noop}
        subtitleLabel="Sample flock"
        right={
          <SegmentedControl
            size="fit"
            accessibilityLabel="Show"
            options={[
              { value: "all", label: "All" },
              { value: "eggs", label: "Eggs" },
              { value: "expenses", label: "Expenses" },
            ]}
            value={filter}
            onChange={setFilter}
          />
        }
      />
      <MonthStrip
        label={month.label}
        eggs={strip.eggs}
        spent={strip.spent}
        perDozen={strip.perDozen}
        loading={strip.loading}
        accessibilityLabel={strip.accessibilityLabel}
      />
      <MonthStrip label={month.label} eggs={null} spent={null} perDozen={null} loading accessibilityLabel={`${month.label}: loading`} />
      {groups.map((g) => (
        <WeekSection key={g.weekStart} group={g} renderRow={renderRow} />
      ))}
      <StateCard message="Loading history" loading />
    </View>
  );
}

const styles = StyleSheet.create({
  kit: { gap: 12 },
  section: { gap: 6 },
  narrow: { width: 280, alignSelf: "center" },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    alignItems: "center",
  },
  heroSwatch: { borderRadius: 28, padding: 8 },
  heroBlock: { padding: 20 },
  rows: { paddingVertical: 0 },
  barCard: { paddingHorizontal: 14 },
  unpadded: { padding: 20 },
});
