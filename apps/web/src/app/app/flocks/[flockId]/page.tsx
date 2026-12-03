import { currentUsr } from "@lib/auth";
import { isDbBackedUser } from "@lib/db-user";
import { notFound, redirect } from "next/navigation";
import { FlockScreen } from "../../../../components/homestead/flock/FlockScreen";
import { getFlockBasic } from "../../../../services/flocks.service";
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
  if (!(await ownsFlock(flockId, user.id))) {
    // Deleting this flock revalidates the page while it is still open; its owner goes to Today instead of a 404.
    const basic = await getFlockBasic(flockId);
    if (basic && basic.deleted && basic.userId === user.id) redirect("/app");
    notFound();
  }
  return <FlockScreen flockId={flockId} userId={user.id} />;
}
