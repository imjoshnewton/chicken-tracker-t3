"use client";

import { displayableImage } from "@flocknerd/shared";
import Image from "next/image";
import { OutlineButton } from "../ui/Buttons";

/** The flock's photo, or a dashed placeholder whose "Add a photo" opens Edit flock. */
export function FlockPhoto({
  url,
  name,
  onAdd,
}: {
  url: string | null | undefined;
  name: string;
  onAdd(opener: HTMLElement): void;
}) {
  const src = displayableImage(url);
  if (src) {
    return (
      <div className="relative min-h-[15rem] min-w-0 overflow-hidden rounded-[24px]">
        <Image src={src} alt={`Photo of ${name}`} fill sizes="(min-width: 780px) 40vw, 100vw" className="object-cover" />
      </div>
    );
  }
  return (
    <div className="flex min-h-[15rem] min-w-0 flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-dashed border-hs-sage bg-hs-surface-muted p-5 text-center">
      <p className="min-w-0 text-[0.8125rem] font-semibold text-hs-text-accent">No photo yet</p>
      <OutlineButton onClick={(e) => onAdd(e.currentTarget)}>Add a photo</OutlineButton>
    </div>
  );
}
