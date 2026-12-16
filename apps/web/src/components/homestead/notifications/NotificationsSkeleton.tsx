import { Bone, SkeletonCard, SkeletonHeader, SkeletonPage, TextBone } from "../ui/Skeleton";

const GROUPS = [
  { title: "w-16", meta: "w-16", rows: ["w-48", "w-40", "w-52"] },
  { title: "w-24", meta: undefined, rows: ["w-44", "w-36"] },
];

/** Notifications' loading.tsx: the header and grouped cards in the 760 px column. */
export function NotificationsSkeleton() {
  return (
    <SkeletonPage label="Loading notifications…">
      <SkeletonHeader subtitle="w-28" title="w-60" />
      <div className="flex w-full min-w-0 max-w-[760px] flex-col gap-5">
        <NotificationGroupsSkeleton />
      </div>
    </SkeletonPage>
  );
}

/** Grouped cards of notification rows (also NotificationsScreen's body while the list loads). */
export function NotificationGroupsSkeleton() {
  return (
    <>
      {GROUPS.map((g) => (
        <SkeletonCard key={g.title} title={g.title} meta={g.meta}>
          <div className="flex min-w-0 flex-col">
            {g.rows.map((w) => (
              <div key={w} className="flex min-h-[4.25rem] min-w-0 items-center gap-3.5 border-t border-hs-divider py-3">
                <Bone className="size-2.5 shrink-0 rounded-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 min-[480px]:flex-row min-[480px]:items-center min-[480px]:gap-3.5">
                  <div className="flex min-w-0 flex-col min-[480px]:flex-1">
                    <TextBone line="h-[22px]" className={w} />
                    <TextBone line="h-5" className="w-64" />
                  </div>
                  <TextBone line="h-5" className="w-12" />
                </div>
                <Bone className="h-11 w-16 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
        </SkeletonCard>
      ))}
    </>
  );
}
