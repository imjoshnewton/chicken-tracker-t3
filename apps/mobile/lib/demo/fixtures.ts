/**
 * Built-in sample data for demo mode (EXPO_PUBLIC_DEMO=1, App Store screenshots): what each query the app makes
 * would return for one flock, "Hillside Flock" in ZIP 17201, built relative to the demo day (`demoToday`, a spring
 * day pinned from the device's local date) so a capture on any date shows a healthy, recent flock. Values mean what the API's do: `YYYY-MM-DD` dates, half-open `[from, to)`
 * ranges, UTC timestamp strings, eggs per hen per day, pages of 25 newest first. Typed with the router's outputs,
 * so `tsc` fails when an API shape changes. Deterministic: the same inputs always give the same answer.
 */
import type { RouterOutputs } from "@flocknerd/api";
import {
  addDaysDateOnly,
  addMonthsToMonth,
  averagePerDay,
  dateOnlyToLocalDate,
  daysInMonthOf,
  flockLatitude,
  formatDateOnly,
  monthOfDateOnly,
  monthStartDateOnly,
  perDozen,
  toDateOnly,
  seasonalTarget,
  utcTimestamp,
  type DateOnly,
} from "@flocknerd/shared";

type Out = RouterOutputs;
type Flock = Out["flocks"]["getFlock"];
type Task = Flock["tasks"][number];
type LogItem = Out["logs"]["getFlockLogPage"]["items"][number];
type ExpenseItem = Out["expenses"]["getFlockExpensePage"]["items"][number];
type Notification = Out["auth"]["getUserNotifications"][number];
/** `auth.getUser` is typed `any` (the session user); its value is the user row `updateUser` returns. */
type User = Out["auth"]["updateUser"];
type MonthSummary = Out["stats"]["getMonthSummary"];

export const DEMO_FLOCK_ID = "demo-flock";
export const DEMO_USER_ID = "demo-user";
export const DEMO_ZIP = "17201";
/**
 * Days of egg logs, ending yesterday: enough that the most recent complete June is always covered. Today has none, so
 * the Today shot shows the morning state ("Not logged yet", the suggested count and an active Log button).
 */
export const DEMO_LOG_DAYS = 430;
/** Days ago with a short laying dip, so Trends has something to show. */
const DIP_DAYS_AGO = new Set([10, 11, 12]);
const DIP_FACTOR = 0.45;
const NOISE = 0.15;
const PAGE_SIZE = 25;

const FLOCK_NAME = "Hillside Flock";
const FLOCK_DESCRIPTION = "Twelve layers on a hillside in south-central Pennsylvania";

const BREEDS = [
  { id: "demo-breed-1", breed: "Black Australorp", count: 4, perYear: 250 },
  { id: "demo-breed-2", breed: "Barred Rock", count: 3, perYear: 260 },
  { id: "demo-breed-3", breed: "Buff Orpington", count: 3, perYear: 200 },
  { id: "demo-breed-4", breed: "Easter Egger", count: 2, perYear: 240 },
].map((b) => ({ ...b, averageProduction: b.perYear / 365 }));

const latitude = flockLatitude(DEMO_ZIP);

// ---------- deterministic noise ----------

/** FNV-1a of `key`, then one mulberry32 step: a number in [0, 1) that depends only on `key`. */
function seeded(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let t = (h + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** The local instant `hour`:`minute` on `day`, as the API's UTC timestamp string. */
function stamp(day: DateOnly, hour: number, minute = 0): string {
  const date = dateOnlyToLocalDate(day);
  date.setHours(hour, minute, 0, 0);
  return utcTimestamp(date);
}

const inRange = (date: string, from: string, to: string) => date >= from && date < to;

// ---------- egg logs and expenses ----------

/** Every egg log, oldest first: one per breed per day that laid, the flock's day total split by breed rate. */
function buildLogs(today: DateOnly): LogItem[] {
  const logs: LogItem[] = [];
  const target = BREEDS.reduce((sum, b) => sum + b.count * b.averageProduction, 0);
  // Carried fractions, so over time each breed lays its share of the flock's total.
  const carry = BREEDS.map(() => 0);
  for (let ago = DEMO_LOG_DAYS; ago >= 1; ago--) {
    const date = addDaysDateOnly(today, -ago);
    const noise = 1 + (seeded(date) * 2 - 1) * NOISE;
    const dip = DIP_DAYS_AGO.has(ago) ? DIP_FACTOR : 1;
    const total = Math.round(seasonalTarget(BREEDS, date, latitude) * noise * dip);

    const counts = BREEDS.map((b, i) => {
      carry[i]! += (total * b.count * b.averageProduction) / target;
      return Math.floor(carry[i]!);
    });
    let left = total - counts.reduce((sum, c) => sum + c, 0);
    const byRemainder = BREEDS.map((_, i) => i).sort((a, b) => carry[b]! - counts[b]! - (carry[a]! - counts[a]!));
    for (const i of byRemainder) {
      if (left <= 0) break;
      counts[i]!++;
      left--;
    }

    BREEDS.forEach((b, i) => {
      carry[i]! -= counts[i]!;
      if (counts[i]! <= 0) return;
      logs.push({
        id: `demo-log-${date}-${i + 1}`,
        date,
        count: counts[i]!,
        breedId: b.id,
        notes: dip < 1 && i === 0 ? "Cold snap, a slow day" : null,
      });
    });
  }
  return logs;
}

/** Every expense, oldest first: feed every 2 weeks ($28–34), and bedding, grit and oyster shell each month. */
function buildExpenses(today: DateOnly): ExpenseItem[] {
  const expenses: ExpenseItem[] = [];
  for (let ago = DEMO_LOG_DAYS - 1; ago >= 0; ago--) {
    const date = addDaysDateOnly(today, -ago);
    const day = Number(date.slice(8, 10));
    const add = (kind: string, amount: number, category: string, memo: string) =>
      expenses.push({ id: `demo-expense-${date}-${kind}`, date, amount, category, memo });
    if (ago % 14 === 3) add("feed", Math.round((28 + seeded(`feed ${date}`) * 6) * 100) / 100, "feed", "Layer feed, 50 lb");
    if (day === 5) add("bedding", 12.99, "other", "Pine shavings");
    if (day === 12) add("grit", 8.49, "suplements", "Grit");
    if (day === 20) add("oyster", 11.99, "suplements", "Oyster shell");
  }
  return expenses;
}

let cache: { today: DateOnly; logs: LogItem[]; expenses: ExpenseItem[] } | null = null;

function data(today: DateOnly) {
  if (cache?.today !== today) cache = { today, logs: buildLogs(today), expenses: buildExpenses(today) };
  return cache;
}

function dailyTotals(today: DateOnly, from: string, to: string): Out["stats"]["getDailyTotals"] {
  const totals = new Map<string, number>();
  for (const log of data(today).logs) {
    if (inRange(log.date, from, to)) totals.set(log.date, (totals.get(log.date) ?? 0) + log.count);
  }
  return [...totals].map(([date, total]) => ({ date, total }));
}

function breedRates(today: DateOnly, from: string, to: string): Out["stats"]["getBreedRates"] {
  const totals = new Map<string | null, number>();
  for (const log of data(today).logs) {
    if (inRange(log.date, from, to)) totals.set(log.breedId, (totals.get(log.breedId) ?? 0) + log.count);
  }
  return [...totals].map(([breedId, total]) => ({ breedId, total }));
}

function rangeExpenses(today: DateOnly, from: string, to: string): Out["stats"]["getRangeExpenses"] {
  const totals = new Map<string, number>();
  for (const e of data(today).expenses) {
    if (inRange(e.date, from, to)) totals.set(e.category, (totals.get(e.category) ?? 0) + e.amount);
  }
  return [...totals].map(([category, total]) => ({ category, total: Math.round(total * 100) / 100 }));
}

/** The API's `summarizeMonth` over the fixture data. */
function monthSummary(month: string, today: DateOnly): MonthSummary {
  const from = monthStartDateOnly(month);
  const current = month === monthOfDateOnly(today);
  const to = current ? addDaysDateOnly(today, 1) : monthStartDateOnly(addMonthsToMonth(month, 1));
  const daysInMonth = daysInMonthOf(month);
  const days = current ? Number(today.slice(8, 10)) : daysInMonth;
  const daily = dailyTotals(today, from, to);
  const totalEggs = daily.reduce((sum, d) => sum + d.total, 0);
  let bestDay: MonthSummary["bestDay"] = null;
  for (const d of daily) if (d.total > 0 && (!bestDay || d.total >= bestDay.total)) bestDay = d;
  const expensesByCategory = rangeExpenses(today, from, to).sort((a, b) => b.total - a.total);
  const totalSpent = expensesByCategory.reduce((sum, c) => sum + c.total, 0);
  return {
    month,
    from,
    to,
    days,
    daysInMonth,
    totalEggs,
    avgPerDay: averagePerDay(totalEggs, days),
    daysLogged: daily.length,
    bestDay,
    daily,
    breedTotals: breedRates(today, from, to),
    expensesByCategory,
    totalSpent,
    perDozen: perDozen(totalSpent, totalEggs),
  };
}

/** One page of `items` newest first (date, then id, descending), as the API's `toPage`. */
function page<T extends { date: string; id: string }>(items: T[], cursor: number) {
  const sorted = [...items].sort((a, b) =>
    a.date === b.date ? (a.id < b.id ? 1 : -1) : a.date < b.date ? 1 : -1,
  );
  const rows = sorted.slice(cursor * PAGE_SIZE, cursor * PAGE_SIZE + PAGE_SIZE + 1);
  return { items: rows.slice(0, PAGE_SIZE), nextCursor: rows.length > PAGE_SIZE ? cursor + 1 : null };
}

// ---------- flock, user, notifications ----------

/**
 * Today (the pinned demo day) lists open chores due on or before it; the flock screen's Recurring chores card
 * (`choreSchedule`) labels each recurring chore against the real clock, and the pinned day is always on or before
 * the real one. So the chore Today shows due is a one-off due on the pinned day (recurring chores only appear on
 * the flock screen), and the recurring chores are next due after the real `now`, which is always after the pinned
 * day too: Today never shows them, and the flock screen never shows them overdue.
 */
function tasks(today: DateOnly, now: Date): Task[] {
  const task = (id: string, title: string, description: string, dueDate: string, recurrence: string): Task => ({
    id,
    title,
    description,
    dueDate,
    recurrence,
    status: "Incomplete",
    userId: DEMO_USER_ID,
    flockId: DEMO_FLOCK_ID,
    completed: false,
    completedAt: null,
  });
  const realDay = toDateOnly(now);
  // The API's order: open chores by due date. Chores repeat daily, weekly, monthly or yearly only, so "every
  // 3 days" is a one-off chore due in 3 days.
  return [
    task("demo-task-1", "Change the water", "", stamp(today, 8), ""),
    task("demo-task-2", "Change the water", "", stamp(addDaysDateOnly(realDay, 1), 8), "daily"),
    task("demo-task-3", "Refill feed", "Every 3 days", stamp(addDaysDateOnly(realDay, 3), 8), ""),
    task("demo-task-4", "Clean the coop", "", stamp(addDaysDateOnly(realDay, 4), 10), "weekly"),
  ];
}

function flock(today: DateOnly, now: Date): Flock {
  return {
    id: DEMO_FLOCK_ID,
    userId: DEMO_USER_ID,
    name: FLOCK_NAME,
    description: FLOCK_DESCRIPTION,
    imageUrl: "",
    type: "chickens",
    zip: DEMO_ZIP,
    deleted: false,
    breeds: BREEDS.map((b) => ({
      id: b.id,
      name: null,
      breed: b.breed,
      description: null,
      count: b.count,
      imageUrl: null,
      averageProduction: b.averageProduction,
      flockId: DEMO_FLOCK_ID,
      deleted: false,
    })),
    tasks: tasks(today, now),
  };
}

function user(today: DateOnly): User {
  const joined = stamp(addDaysDateOnly(today, -(DEMO_LOG_DAYS + 2)), 19);
  return {
    id: DEMO_USER_ID,
    name: "Sam Rivera",
    email: "sam@example.com",
    emailVerified: null,
    image: null,
    defaultFlock: DEMO_FLOCK_ID,
    onboardingStartedAt: joined,
    onboardingCompletedAt: joined,
    onboardingCurrentStep: 5,
    onboardingContext: {},
    clerkId: "demo",
    secondaryClerkId: null,
    deletionRequestedAt: null,
  };
}

/** Newest first, the two newest unread. */
function notifications(today: DateOnly): Notification[] {
  const summaryOf = (monthsBack: number, ago: number, read: boolean): Notification => {
    const month = addMonthsToMonth(monthOfDateOnly(today), -monthsBack);
    const name = formatDateOnly(monthStartDateOnly(month), "MMMM");
    const date = stamp(addDaysDateOnly(today, -ago), 9);
    return {
      id: `demo-notification-summary-${month}`,
      title: `Your ${name} summary is ready`,
      message: `See how ${FLOCK_NAME} did in ${name}.`,
      date,
      read,
      readDate: read ? date : null,
      userId: DEMO_USER_ID,
      link: `/app/flocks/${DEMO_FLOCK_ID}/summary?month=${Number(month.slice(5))}&year=${month.slice(0, 4)}`,
      action: "View",
    };
  };
  const welcome = stamp(addDaysDateOnly(today, -(DEMO_LOG_DAYS + 2)), 19);
  return [
    {
      id: "demo-notification-chore",
      title: "Chore due today",
      message: "Change the water is due today.",
      date: stamp(today, 7),
      read: false,
      readDate: null,
      userId: DEMO_USER_ID,
      link: `/app/flocks/${DEMO_FLOCK_ID}`,
      action: "View",
    },
    summaryOf(1, Number(today.slice(8, 10)) - 1, false),
    summaryOf(2, Number(today.slice(8, 10)) + 29, true),
    {
      id: "demo-notification-welcome",
      title: "Welcome to FlockNerd",
      message: `${FLOCK_NAME} is set up. Log your first eggs from Today.`,
      date: welcome,
      read: true,
      readDate: welcome,
      userId: DEMO_USER_ID,
      link: "/app",
      action: "View",
    },
  ];
}

// ---------- queries ----------

type Range = { from: string; to: string };
const field = (input: unknown, key: string): unknown =>
  input && typeof input === "object" ? (input as Record<string, unknown>)[key] : undefined;
const range = (input: unknown): Range => ({ from: String(field(input, "from")), to: String(field(input, "to")) });
const cursorOf = (input: unknown) => Number(field(input, "cursor") ?? 0) || 0;

/** Each query path's answer for `input`, as of the device's local `today`. */
const queries: { [path: string]: (input: unknown, today: DateOnly, now: Date) => unknown } = {
  "flocks.getFlocks": (): Out["flocks"]["getFlocks"] => [
    {
      id: DEMO_FLOCK_ID,
      name: FLOCK_NAME,
      description: FLOCK_DESCRIPTION,
      imageUrl: "",
      type: "chickens",
      userId: DEMO_USER_ID,
    },
  ],
  "flocks.getFlock": (_, today, now): Flock => flock(today, now),
  "flocks.getFlockBreeds": (): Out["flocks"]["getFlockBreeds"] =>
    BREEDS.map((b) => ({
      id: b.id,
      label: b.breed,
      count: b.count,
      averageProduction: b.averageProduction,
      deleted: false,
    })),
  "flocks.getFlockLocation": (): Out["flocks"]["getFlockLocation"] => ({ zip: DEMO_ZIP }),
  "stats.getDailyTotals": (input, today) => dailyTotals(today, range(input).from, range(input).to),
  "stats.getBreedRates": (input, today) => breedRates(today, range(input).from, range(input).to),
  "stats.getRangeExpenses": (input, today) => rangeExpenses(today, range(input).from, range(input).to),
  "stats.getMonthSummary": (input, today) => monthSummary(String(field(input, "month")), today),
  "auth.getUser": (_, today) => user(today),
  "auth.getUserNotifications": (_, today): Out["auth"]["getUserNotifications"] => notifications(today),
  "auth.getUserUnreadNotifications": (_, today): Out["auth"]["getUserUnreadNotifications"] =>
    notifications(today).filter((n) => !n.read),
  "onboarding.getState": (_, today, now): Out["onboarding"]["getState"] => {
    const f = flock(today, now);
    return {
      needsOnboarding: false,
      unlockedStep: 5,
      flockMissing: false,
      context: {},
      flock: {
        id: f.id,
        name: f.name,
        type: f.type,
        breeds: f.breeds.map(({ id, name, breed, description, count, averageProduction, deleted }) => ({
          id,
          name,
          breed,
          description,
          count,
          averageProduction,
          deleted,
        })),
      },
    };
  },
  "logs.getFlockLogPage": (input, today): Out["logs"]["getFlockLogPage"] => page(data(today).logs, cursorOf(input)),
  "expenses.getFlockExpensePage": (input, today): Out["expenses"]["getFlockExpensePage"] =>
    page(data(today).expenses, cursorOf(input)),
};

/**
 * The fixture for query `path` with `input`, or undefined when demo mode has none. `today` is the demo day
 * (`demoToday`); `now` is the real clock, which only the flock screen's chore schedule reads.
 */
export function demoResponse(path: string, input: unknown, today: DateOnly, now: Date = new Date()): unknown {
  return queries[path]?.(input, today, now);
}

// ---------- mutations ----------

/** Postgres's answer to a write whose rows the API doesn't return (createLog, createBreed…). */
const written = { command: "INSERT", rowCount: 1, oid: 0, fields: [], rows: [] } as unknown as Out["logs"]["createLog"];

/**
 * Each mutation's no-op answer, shaped like the API's where a screen might read it, so a tap during a capture
 * shows no error. Nothing is stored: the next read returns the same fixtures.
 */
const mutations: { [path: string]: (input: unknown, today: DateOnly, now: Date) => unknown } = {
  "logs.createLog": (): Out["logs"]["createLog"] => written,
  "logs.updateLog": (input): Out["logs"]["updateLog"] => {
    const i = input as { id: string; date: string; count: number; breedId: string | null; notes: string };
    return { id: i.id, date: i.date, count: i.count, breedId: i.breedId, notes: i.notes, flockId: DEMO_FLOCK_ID };
  },
  "logs.deleteLog": (input, today): Out["logs"]["deleteLog"] => ({
    id: String(field(input, "id")),
    date: today,
    count: 0,
    breedId: null,
    notes: null,
    flockId: DEMO_FLOCK_ID,
  }),
  "expenses.createExpense": (): Out["expenses"]["createExpense"] => written,
  "expenses.updateExpense": (input): Out["expenses"]["updateExpense"] => {
    const i = input as { id: string; date: string; amount: number; category: string; memo: string };
    return { ...i, flockId: DEMO_FLOCK_ID };
  },
  "expenses.deleteExpense": (input, today): Out["expenses"]["deleteExpense"] => ({
    id: String(field(input, "id")),
    date: today,
    amount: 0,
    category: "other",
    memo: null,
    flockId: DEMO_FLOCK_ID,
  }),
  "tasks.createTask": (input, today, now): Out["tasks"]["createTask"] => ({
    ...tasks(today, now)[0]!,
    id: "demo-task-new",
    title: String(field(input, "title") ?? ""),
    description: String(field(input, "description") ?? ""),
    recurrence: String(field(input, "recurrence") ?? ""),
  }),
  "tasks.markComplete": (input, today, now): Out["tasks"]["markComplete"] => {
    const found = tasks(today, now).find((t) => t.id === field(input, "id")) ?? tasks(today, now)[0]!;
    // Completed on the demo day, so Today lists it as done.
    return { ...found, completed: true, status: "Complete", completedAt: stamp(today, 9) };
  },
  "tasks.updateTask": (input, today, now): Out["tasks"]["updateTask"] =>
    tasks(today, now).find((t) => t.id === field(input, "id")) ?? tasks(today, now)[0]!,
  "tasks.deleteTask": (input, today, now): Out["tasks"]["deleteTask"] =>
    tasks(today, now).find((t) => t.id === field(input, "id")) ?? tasks(today, now)[0]!,
  "breeds.createBreed": (): Out["breeds"]["createBreed"] => written,
  "breeds.updateBreed": (): Out["breeds"]["updateBreed"] => written,
  "breeds.deleteBreed": (): Out["breeds"]["deleteBreed"] => written,
  "flocks.createFlock": (_, today, now): Out["flocks"]["createFlock"] => {
    const { breeds: _b, tasks: _t, ...row } = flock(today, now);
    return row;
  },
  "flocks.updateFlock": (_, today, now): Out["flocks"]["updateFlock"] => {
    const { breeds: _b, tasks: _t, ...row } = flock(today, now);
    return row;
  },
  "auth.setDefaultFlock": (): Out["auth"]["setDefaultFlock"] => written,
  "auth.markNotificationasRead": (input, today): Out["auth"]["markNotificationasRead"] => {
    const found = notifications(today).find((n) => n.id === field(input, "id")) ?? notifications(today)[0]!;
    return { ...found, read: true, readDate: utcTimestamp(new Date()) };
  },
  "onboarding.finish": (): Out["onboarding"]["finish"] => ({ completedAt: utcTimestamp(new Date()) }),
};

/**
 * The no-op answer to mutation `path`: its API-shaped value when listed, else `{}` (a write a screen only awaits).
 * Mutations always succeed in demo mode.
 */
export function demoMutationResponse(path: string, input: unknown, today: DateOnly, now: Date = new Date()): unknown {
  return mutations[path]?.(input, today, now) ?? {};
}
