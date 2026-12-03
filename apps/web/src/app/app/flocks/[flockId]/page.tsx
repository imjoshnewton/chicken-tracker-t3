import { currentUsr } from "@lib/auth";
import { isDbBackedUser } from "@lib/db-user";
import { notFound, redirect } from "next/navigation";
import { FlockScreen } from "../../../../components/homestead/flock/FlockScreen";
import { ownsFlock } from "../../../../services/ownership.service";

export const metadata = {
  title: "FlockNerd - Flock",
  description: "Flock Stats for Nerds",
};

export const runtime = "nodejs";

export default async function Page(props: { params: Promise<{ flockId: string }> }) {
  const { flockId } = await props.params;
  const user = await currentUsr();
  if (typeof flockId !== "string" || !isDbBackedUser(user)) notFound();
  // A flock this user can't see (missing, deleted or someone else's) goes to Today, the same answer for every
  // case so it says nothing about which. Deleting the open flock revalidates this page before the dialog's
  // navigation lands; this keeps that render from showing a 404. Today never sends anyone to a flock they
  // can't see, so this can't loop.
  if (!(await ownsFlock(flockId, user.id))) redirect("/app");
  return <FlockScreen flockId={flockId} userId={user.id} />;
}
