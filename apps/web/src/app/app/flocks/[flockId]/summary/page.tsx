import { currentUsr } from "@lib/auth";
import { isDbBackedUser } from "@lib/db-user";
import { notFound, redirect } from "next/navigation";
import { SummaryScreen } from "../../../../../components/homestead/summary/SummaryScreen";
import { ownsFlock } from "../../../../../services/ownership.service";

export const metadata = {
  title: "FlockNerd - Flock Summary",
  description: "Flock Stats for Nerds",
};

/** One search value as the URL gave it: a repeated or missing parameter is `undefined`. */
function single(v: string | string[] | undefined): string | undefined {
  return typeof v === "string" ? v : undefined;
}

export default async function Summary(props: {
  params: Promise<{ flockId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { flockId } = await props.params;
  const searchParams = await props.searchParams;
  const user = await currentUsr();
  if (typeof flockId !== "string" || !isDbBackedUser(user)) notFound();
  // As on the Flock page: a flock this user can't see (missing, deleted or someone else's) goes to Today.
  if (!(await ownsFlock(flockId, user.id))) redirect("/app");
  // The month is read on the client against the browser's day (the cron's ?month=MM&year=YYYY), never the server's.
  return (
    <SummaryScreen
      key={flockId}
      flockId={flockId}
      month={single(searchParams?.month)}
      year={single(searchParams?.year)}
    />
  );
}
