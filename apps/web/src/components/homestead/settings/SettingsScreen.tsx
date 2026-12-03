"use client";

import { useClerk } from "@clerk/nextjs";
import { APPEARANCE_OPTIONS, createSignOutGate, defaultFlockLabel } from "@flocknerd/shared";
import { trpc } from "@utils/trpc";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { signOutDeps, type SelectionSnapshot } from "../../../lib/screens/settings-actions";
import { clearCookie, FLOCK_COOKIE, readCookie, writeCookie } from "../../../lib/shell/cookies";
import { selectedFlockStore } from "../../../lib/shell/selected-flock-store";
import { signOutLatch } from "../../../lib/shell/sign-out-latch";
import { useAppearance } from "../../shell/AppearanceProvider";
import { useCurrentFlock } from "../../shell/CurrentFlockProvider";
import { useChoreCompletions } from "../today/ChoreCompletionsProvider";
import { Card } from "../ui/Card";
import { HOMESTEAD_MAIN } from "../ui/Layout";
import { PageHeader } from "../ui/PageHeader";
import { Segmented } from "../ui/Segmented";
import { DefaultFlockDialog } from "./DefaultFlockDialog";
import { ProfileCard, type SettingsProfile } from "./ProfileCard";
import { ProfileDialog } from "./ProfileDialog";
import { SettingsRow, SettingsRows } from "./SettingsRow";

const TITLE_ID = "settings-title";

const snapshotSelection = (): SelectionSnapshot => ({
  store: selectedFlockStore.get(),
  cookie: readCookie(FLOCK_COOKIE),
});

const clearSelection = () => {
  clearCookie(FLOCK_COOKIE);
  selectedFlockStore.clear();
};

// Explicit: releasing the latch re-runs no effect, so the shell would otherwise stay cleared.
const restoreSelection = (s: SelectionSnapshot) => {
  if (s.cookie !== null) writeCookie(FLOCK_COOKIE, s.cookie);
  if (s.store !== null) selectedFlockStore.set(s.store);
};

/** Settings at `/app/settings`: profile and Sign out; default flock; appearance. */
export function SettingsScreen({ profile, userId }: { profile: SettingsProfile; userId: string }) {
  const { signOut } = useClerk();
  const { appearance, setAppearance } = useAppearance();
  const { flocks } = useCurrentFlock();
  const chores = useChoreCompletions();
  const userQuery = trpc.auth.getUser.useQuery({ clerkId: "" });

  // The gate lives as long as the screen; it reads pending chores and Clerk through a ref, so a
  // check made inside a callback sees the current state, not the last render's.
  const ref = useRef({ ...chores, signOut });
  ref.current = { ...chores, signOut };
  const [waiting, setWaiting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [gate] = useState(() =>
    createSignOutGate(
      signOutDeps({
        pendingTicks: () => Object.keys(ref.current.states).length,
        completionFailures: () => ref.current.failures(),
        flush: () => ref.current.controller.flush(),
        engageLatch: signOutLatch.engage,
        releaseLatch: signOutLatch.release,
        snapshotSelection,
        clearSelection,
        restoreSelection,
        clerkSignOut: async () => {
          setSigningOut(true);
          try {
            await ref.current.signOut();
          } catch (e) {
            setSigningOut(false);
            throw e;
          }
        },
        // A hard load: drops every cache and module singleton (the latch included).
        hardNavigateHome: () => window.location.assign("/"),
        onChange: setWaiting,
        onBlocked: () => toast.error("A chore didn't save. Try it again, then sign out."),
        onError: () => toast.error("Couldn't sign out. Try again."),
      }),
    ),
  );

  // Re-check a waiting sign out whenever a chore completion settles or fails.
  useEffect(() => {
    void gate.changed();
  }, [gate, chores.states]);

  const [profileOpen, setProfileOpen] = useState(false);
  const [defaultOpen, setDefaultOpen] = useState(false);
  const editRef = useRef<HTMLButtonElement>(null);
  const defaultRowRef = useRef<HTMLElement | null>(null);

  const user = userQuery.data as { defaultFlock?: string | null } | null | undefined;
  const userLoaded = user !== undefined;
  const userFailed = !userLoaded && userQuery.isError && !userQuery.isFetching;
  const defaultValue = userLoaded
    ? defaultFlockLabel(flocks, user?.defaultFlock)
    : userFailed
      ? "Couldn't load. Try again"
      : "Loading…";
  const signOutActive = waiting || signingOut;

  return (
    <main aria-labelledby={TITLE_ID} className={HOMESTEAD_MAIN}>
      <PageHeader id={TITLE_ID} subtitle="Account and preferences" title="Settings" />
      <div className="flex min-w-0 flex-wrap items-start gap-5">
        <div className="min-w-0 flex-[1_1_300px]">
          <ProfileCard
            profile={profile}
            onEdit={() => setProfileOpen(true)}
            editRef={editRef}
            signOut={{ onClick: () => void gate.request(), waiting, signingOut }}
          />
        </div>
        <div className="flex min-w-0 flex-[1.8_1_460px] flex-col gap-5">
          <Card title="Flock" className="!gap-1">
            <SettingsRows>
              <SettingsRow
                title="Default flock"
                subtitle="Opens on the Today screen"
                value={defaultValue}
                // Once a sign out is under way no new default is saved.
                disabled={signOutActive || (!userLoaded && !userFailed)}
                onClick={(e) => {
                  if (gate.active()) return;
                  if (userFailed) {
                    void userQuery.refetch();
                    return;
                  }
                  if (!userLoaded) return;
                  defaultRowRef.current = e.currentTarget;
                  setDefaultOpen(true);
                }}
              />
            </SettingsRows>
          </Card>
          <Card title="App" className="!gap-1">
            <SettingsRows>
              <SettingsRow title="Appearance">
                <Segmented label="Appearance" options={APPEARANCE_OPTIONS} value={appearance} onChange={setAppearance} />
              </SettingsRow>
            </SettingsRows>
          </Card>
        </div>
      </div>

      <ProfileDialog
        open={profileOpen}
        onOpenChange={setProfileOpen}
        profile={profile}
        userId={userId}
        returnFocusTo={() => editRef.current}
      />
      <DefaultFlockDialog
        open={defaultOpen}
        onOpenChange={setDefaultOpen}
        currentDefault={user?.defaultFlock ?? null}
        returnFocusTo={() => defaultRowRef.current}
      />
    </main>
  );
}
