import {
  Bone,
  HeroStripBone,
  SegmentedBone,
  SkeletonHeader,
  SkeletonPage,
  TextBone,
  type SkeletonHeading,
} from "../ui/Skeleton";

const ROWS = ["w-28", "w-36", "w-24", "w-32", "w-40", "w-28", "w-36", "w-24"];

/** History while it loads (its loading.tsx and HistoryScreen's own): filter, month strip, entries table. */
export function HistorySkeleton({ heading }: { heading?: SkeletonHeading }) {
  return (
    <SkeletonPage label="Loading history…" heading={heading}>
      <SkeletonHeader subtitle="w-32" title="w-36" actions={<SegmentedBone count={3} />} />
      <HeroStripBone
        count={4}
        className="grid-cols-2 gap-y-3 wide:grid-cols-4"
        cellClass={(i) =>
          i === 0 ? "" : i === 2 ? "wide:border-l wide:border-hs-hero-divider" : "border-l border-hs-hero-divider"
        }
      />
      <HistoryTableSkeleton />
    </SkeletonPage>
  );
}

/** HistoryTable's card: the header row and rows in its column widths. */
export function HistoryTableSkeleton() {
  return (
    <div className="min-w-0 overflow-hidden rounded-[24px] border border-hs-border bg-hs-surface px-5 py-2">
      <div className="min-w-[620px]">
        <div className="flex h-10 items-center">
          <div className="w-[150px] shrink-0 pr-3">
            <TextBone line="h-5" className="w-10" />
          </div>
          <div className="min-w-0 flex-1 pr-3">
            <TextBone line="h-5" className="w-10" />
          </div>
          <div className="w-[150px] shrink-0 pr-3">
            <TextBone line="h-5" className="w-28" />
          </div>
          <div className="flex w-[90px] shrink-0 justify-end pr-3">
            <TextBone line="h-5" className="w-14" />
          </div>
          <div className="w-[44px] shrink-0" />
        </div>
        {ROWS.map((w, i) => (
          <div key={i} className="flex min-h-[3.25rem] items-center border-t border-hs-divider">
            <div className="w-[150px] shrink-0 pr-3">
              <TextBone line="h-5" className="w-20" />
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-2.5 pr-3">
              <Bone className="h-5 w-12 shrink-0 rounded-full" />
              <TextBone line="h-[22px]" className={w} />
            </div>
            <div className="w-[150px] shrink-0 pr-3">
              <TextBone line="h-5" className="w-20" />
            </div>
            <div className="flex w-[90px] shrink-0 justify-end pr-3">
              <TextBone line="h-7" className="w-10" />
            </div>
            <div className="flex w-[44px] shrink-0 justify-center">
              <Bone className="size-6 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
