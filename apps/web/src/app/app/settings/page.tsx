import { currentUser } from "@clerk/nextjs/server";
import { signInMethodLabel } from "@flocknerd/shared";
import { currentUsr } from "@lib/auth";

import { SettingsScreen } from "../../../components/homestead/settings/SettingsScreen";
import { shellProfile } from "../../../lib/shell/profile";

export const metadata = {
  title: "FlockNerd - Settings",
  description: "Flock Stats for Nerds",
};

export const runtime = "nodejs";

export default async function Page() {
  // The app's own row (name, photo, email); Clerk only for how the person signs in.
  const [user, clerk] = await Promise.all([currentUsr(), currentUser()]);
  const email = user.email ?? user.primaryEmailAddress?.emailAddress ?? null;
  const providers = (clerk?.externalAccounts ?? []).map((a) => a.provider);
  const profile = {
    ...shellProfile({ name: user.name ?? null, image: user.image ?? null, email }, clerk?.fullName ?? user.fullName),
    email,
    method: signInMethodLabel(providers, email),
  };
  return <SettingsScreen profile={profile} userId={user.id} />;
}
