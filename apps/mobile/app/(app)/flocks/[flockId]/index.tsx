import { monthOfDateOnly } from "@flocknerd/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import BreedFormModal from "../../../../components/BreedFormModal";
import EditTaskModal from "../../../../components/EditTaskModal";
import { BreedList } from "../../../../components/flock/BreedList";
import { BreedsTable } from "../../../../components/flock/BreedsTable";
import { ChoreList } from "../../../../components/flock/ChoreList";
import { FlockPhoto } from "../../../../components/flock/FlockPhoto";
import { RecurringChoresCard } from "../../../../components/flock/RecurringChoresCard";
import { SummaryLink } from "../../../../components/flock/SummaryLink";
import {
  Card,
  PillButton,
  PushedHeader,
  ScreenColumn,
  SectionHeader,
  StateCard,
  StatStrip,
} from "../../../../components/ui";
import { Column, Columns } from "../../../../components/wide/Columns";
import { WideHeader } from "../../../../components/wide/WideHeader";
import { fontFamily } from "../../../../constants/theme";
import { useIsWide } from "../../../../hooks/useIsWide";
import { useFlockLatitude, useRefetchFlockLocation } from "../../../../hooks/useFlockLatitude";
import { useTodayOnFocus } from "../../../../hooks/useToday";
import { taskRowView } from "../../../../lib/choreRows";
import {
  displayableImage,
  flockBreedRows,
  flockStripItems,
  recurringChores,
  seasonNote,
  seasonalTarget,
  summaryLinkView,
  type FlockBreed,
} from "../../../../lib/flock";
import { trendsWindow } from "../../../../lib/trends";
import { trpc } from "../../../../lib/trpc";
import { choreSchedule, flockAbout, flockBreedTable } from "../../../../lib/wide";
import { useAddSheet } from "../../../../providers/AddSheetProvider";
import { useChoreCompletions } from "../../../../providers/ChoreCompletionsProvider";
import { useCurrentFlock } from "../../../../providers/CurrentFlockProvider";
import { useTheme } from "../../../../providers/ThemeProvider";

function isNotFound(error: { data?: { code?: string } | null } | null | undefined): boolean {
  return error?.data?.code === "NOT_FOUND";
}

export default function FlockScreen() {
  const { colors, type } = useTheme();
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const wide = useIsWide();
  const today = useTodayOnFocus();
  const params = useLocalSearchParams<{ flockId: string }>();
  const flockId = typeof params.flockId === "string" ? params.flockId : "";
  const enabled = flockId !== "";

  // Derived from today on every render, so a screen left open past midnight reads the new day's window and month.
  const w = trendsWindow("30d", today);
  const month = monthOfDateOnly(today);

  // The same getFlock cache entry Today reads (and a confirmed chore completion writes into).
  // A flock that isn't the user's (or was deleted) won't appear on a retry.
  const retry = (count: number, error: { data?: { code?: string } | null } | null) => !isNotFound(error) && count < 2;
  const flockQuery = trpc.flocks.getFlock.useQuery({ flockId }, { enabled, retry });
  const ratesQuery = trpc.stats.getBreedRates.useQuery({ flockId, from: w.from, to: w.to }, { enabled, retry });
  const summaryQuery = trpc.stats.getMonthSummary.useQuery({ flockId, month, today }, { enabled, retry });
  const latitude = useFlockLatitude(flockId);
  const refetchLocation = useRefetchFlockLocation(flockId);

  // Completions go through the app-wide controller, so a chore pending on Today (undo window or saving) can't be
  // edited here.
  const { states: choreStates, controller: chores } = useChoreCompletions();
  // A breed save closes its form before the refresh after it finishes (the lock is still held then); opening the
  // form in that window would fill it from the pre-save breed, so taps wait for the lock.
  const { isSaving } = useCurrentFlock();
  const { open: openAdd } = useAddSheet();
  const openBreedForm = (breed: FlockBreed | undefined) => {
    if (isSaving()) return;
    setBreedForm({ open: true, breed });
  };

  type Flock = NonNullable<typeof flockQuery.data>;
  type Task = Flock["tasks"][number];
  // Create mode is "no breed" (undefined). Closing keeps the breed, so the form doesn't flip to create mode while
  // it animates out.
  const [breedForm, setBreedForm] = useState<{ open: boolean; breed: FlockBreed | undefined }>({
    open: false,
    breed: undefined,
  });
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    if (!enabled) return;
    setRefreshing(true);
    try {
      await Promise.all([flockQuery.refetch(), ratesQuery.refetch(), summaryQuery.refetch(), refetchLocation()]);
    } finally {
      setRefreshing(false);
    }
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)/(tabs)");
  };

  const flock = flockQuery.data;
  const summary = summaryQuery.data;
  const linkView = summaryLinkView(
    month,
    summary ? { totalEggs: summary.totalEggs, totalSpent: summary.totalSpent } : null,
  );
  const openSummary = () => router.push(`/(app)/flocks/${flockId}/summary`);

  let title = "Flock";
  let editPill: React.ReactNode = null;
  let wideActions: React.ReactNode = null;
  let body: React.ReactNode;

  if (!enabled || isNotFound(flockQuery.error)) {
    body = <StateCard message="This flock isn't available" actionLabel="Go back" onAction={goBack} />;
  } else if (!flock) {
    if (flockQuery.isError && !flockQuery.isFetching) {
      body = (
        <StateCard
          message="Couldn't load this flock."
          actionLabel="Try again"
          onAction={() => {
            void flockQuery.refetch();
            void refetchLocation();
            if (ratesQuery.isError) void ratesQuery.refetch();
            if (summaryQuery.isError) void summaryQuery.refetch();
          }}
        />
      );
    } else {
      body = <StateCard message="Loading flock" loading />;
    }
  } else if (latitude === null) {
    // The strip's targets need the flock's latitude.
    title = flock.name;
    body = <StateCard message="Loading flock" loading />;
  } else {
    title = flock.name;
    editPill = (
      <PillButton
        label="Edit"
        accessibilityLabel={`Edit ${flock.name}`}
        onPress={() => router.push(`/(app)/flocks/${flockId}/edit`)}
      />
    );
    wideActions = (
      <>
        <PillButton
          label="Edit flock"
          accessibilityLabel={`Edit ${flock.name}`}
          onPress={() => router.push(`/(app)/flocks/${flockId}/edit`)}
        />
        <PillButton label={linkView.title} accessibilityLabel={linkView.accessibilityLabel} onPress={openSummary} />
      </>
    );

    const breeds: FlockBreed[] = flock.breeds;
    // Rates still loading or failed leave the rate out of each row (never a guessed 0).
    const rows = flockBreedRows(breeds, ratesQuery.data ?? null, w.days);
    const choreRows = recurringChores(flock.tasks);
    // Started from Recurring chores, so the new chore repeats weekly unless changed.
    const addChore = () => openAdd({ flock: { id: flock.id, name: flock.name }, recurrence: "weekly" });
    const taskById = (id: string) => flock.tasks.find((t) => t.id === id);
    const openTask = (id: string) => {
      // Checked synchronously against the controller, not the rendered row.
      const task = taskById(id);
      if (!task || !taskRowView(task, chores.state(id)).editable) return;
      setEditingTask(task);
    };
    const ratesFailed = ratesQuery.data === undefined && ratesQuery.isError && !ratesQuery.isFetching;
    const ratesError = ratesFailed ? (
      <StateCard
        message="Couldn't load eggs a day by breed."
        actionLabel="Try again"
        onAction={() => void ratesQuery.refetch()}
      />
    ) : null;

    const stripItems = flockStripItems(breeds, today, latitude);
    // The season note only explains a target that exists: today's target of the live breeds.
    const targetToday = seasonalTarget(
      breeds.filter((b) => !b.deleted),
      today,
      latitude,
    );
    const noteText = targetToday > 0 ? seasonNote(today, latitude) : null;
    const note = noteText ? (
      <Text style={[styles.note, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
        {noteText}
      </Text>
    ) : null;

    const description = flock.description?.trim() ?? "";
    const summaryError =
      summary === undefined && summaryQuery.isError && !summaryQuery.isFetching ? (
        <StateCard
          message={`Couldn't load the ${linkView.title}.`}
          actionLabel="Try again"
          onAction={() => void summaryQuery.refetch()}
        />
      ) : null;

    if (wide) {
      const about = flockAbout(flock);
      body = (
        <Columns>
          <Column basis={320}>
            <FlockPhoto uri={displayableImage(flock.imageUrl)} name={flock.name} size="wide" />
            <StatStrip variant="card" items={stripItems} />
            {note}
            <Card padded={false} style={styles.aboutCard}>
              <Text
                accessibilityRole="header"
                style={[styles.aboutTitle, { color: colors.textAccent }]}
                maxFontSizeMultiplier={1.4}
              >
                About
              </Text>
              <Text
                style={[styles.aboutText, { color: about.description ? colors.text : colors.textMuted }]}
                maxFontSizeMultiplier={1.4}
              >
                {about.description ?? "No description yet"}
              </Text>
              {about.typeLabel ? (
                <Text style={[styles.aboutType, { color: colors.textMuted }]} maxFontSizeMultiplier={1.4}>
                  {about.typeLabel}
                </Text>
              ) : null}
            </Card>
          </Column>
          <Column basis={460} grow={1.6}>
            <BreedsTable
              rows={flockBreedTable(breeds, ratesQuery.data ?? null, w.days)}
              onAdd={() => openBreedForm(undefined)}
              onEdit={(row) => openBreedForm(row.breed)}
            />
            {ratesError}
            <RecurringChoresCard
              rows={choreSchedule(flock.tasks, new Date())}
              pending={(id) => {
                const task = taskById(id);
                return !task || !taskRowView(task, choreStates[id]).editable;
              }}
              onOpen={openTask}
              onAdd={addChore}
            />
            {summaryError}
          </Column>
        </Columns>
      );
    } else {
      body = (
        <>
          <FlockPhoto uri={displayableImage(flock.imageUrl)} name={flock.name} />
          <StatStrip variant="card" items={stripItems} />
          {note}
          {description !== "" ? (
            <Text style={[type.body, styles.description, { color: colors.textMuted }]}>{description}</Text>
          ) : null}

          <View style={styles.section}>
            <SectionHeader
              title="Breeds"
              action={{ label: "Add breed", onPress: () => openBreedForm(undefined) }}
            />
            <BreedList rows={rows} onPress={(row) => openBreedForm(row.breed)} />
            {ratesError}
          </View>

          <View style={styles.section}>
            <SectionHeader title="Recurring chores" action={{ label: "Add chore", onPress: addChore }} />
            <ChoreList
              chores={choreRows}
              isEditable={(id) => {
                const task = taskById(id);
                return !!task && taskRowView(task, choreStates[id]).editable;
              }}
              onPress={openTask}
            />
          </View>

          <SummaryLink view={linkView} onPress={openSummary} />
          {summaryError}
        </>
      );
    }
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom + 24 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <ScreenColumn style={[styles.column, { paddingTop: 24 + top }]}>
          {wide ? (
            <WideHeader title={title} subtitle={flock ? "Flock" : null} actions={wideActions} />
          ) : (
            <PushedHeader title={title} right={editPill} />
          )}
          {body}
        </ScreenColumn>
      </ScrollView>
      {enabled ? (
        <BreedFormModal
          visible={breedForm.open}
          onClose={() => setBreedForm((f) => ({ ...f, open: false }))}
          flockId={flockId}
          breed={breedForm.breed}
        />
      ) : null}
      <EditTaskModal visible={!!editingTask} onClose={() => setEditingTask(null)} task={editingTask} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: 20, gap: 12 },
  description: { paddingHorizontal: 4 },
  note: { fontFamily: fontFamily.body, fontSize: 13, paddingHorizontal: 4 },
  section: { gap: 6 },
  aboutCard: { borderRadius: 24, padding: 20, gap: 6 },
  aboutTitle: { fontFamily: fontFamily.bodySemi, fontSize: 13 },
  aboutText: { fontFamily: fontFamily.body, fontSize: 15, lineHeight: 22 },
  aboutType: { fontFamily: fontFamily.body, fontSize: 13 },
});
