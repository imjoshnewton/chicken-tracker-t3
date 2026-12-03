"use client";

import { displayableImage, profileInitial } from "@flocknerd/shared";
import Image from "next/image";
import type { Ref } from "react";
import { COLOR_TRANSITION, FOCUS_RING } from "../../shell/NavPill";
import { OutlineButton } from "../ui/Buttons";

export type SettingsProfile = {
  name: string;
  initial: string;
  image: string | null;
  email: string | null;
  method: string;
};

const ARIA_DISABLED = "aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

/** The left column: who is signed in, Edit profile, and Sign out under the card. */
export function ProfileCard({
  profile,
  onEdit,
  editRef,
  signOut,
}: {
  profile: SettingsProfile;
  onEdit(): void;
  editRef?: Ref<HTMLButtonElement>;
  signOut: { onClick(): void; waiting: boolean; signingOut: boolean };
}) {
  const image = displayableImage(profile.image);
  const busy = signOut.waiting || signOut.signingOut;
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <section
        aria-label="Profile"
        className="flex min-w-0 flex-col items-center gap-2.5 rounded-[24px] border border-hs-border bg-hs-surface p-5 text-center"
      >
        {image ? (
          // Unoptimized: a stored photo may be on a host the image optimizer isn't configured for.
          <Image src={image} alt="" width={72} height={72} unoptimized className="size-[72px] rounded-full object-cover" />
        ) : (
          <div
            aria-hidden="true"
            className="flex size-[72px] items-center justify-center rounded-full bg-hs-hero font-display text-[1.875rem] font-extrabold text-hs-hero-text"
          >
            {profileInitial(profile.name)}
          </div>
        )}
        <h2 title={profile.name} className="w-full min-w-0 truncate text-lg font-semibold text-hs-text">
          {profile.name}
        </h2>
        <p className="w-full min-w-0 break-words text-[0.8125rem] text-hs-text-muted">{profile.method}</p>
        <button
          ref={editRef}
          type="button"
          onClick={onEdit}
          className={`min-h-11 rounded-full px-4 text-[0.9375rem] font-semibold text-hs-primary hover:bg-hs-bg ${FOCUS_RING} ${COLOR_TRANSITION}`}
        >
          Edit profile
        </button>
      </section>
      <OutlineButton
        aria-busy={busy || undefined}
        aria-disabled={busy || undefined}
        onClick={() => {
          if (!busy) signOut.onClick();
        }}
        className={`w-full min-h-[3.25rem] text-base ${ARIA_DISABLED}`}
      >
        {busy ? "Signing out…" : "Sign out"}
      </OutlineButton>
    </div>
  );
}
