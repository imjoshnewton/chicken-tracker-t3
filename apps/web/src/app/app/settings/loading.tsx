import {
  Bone,
  SegmentedBone,
  SkeletonCard,
  SkeletonHeader,
  SkeletonPage,
  TextBone,
} from "../../../components/homestead/ui/Skeleton";

/** SettingsRow's shape: a 60 px row with a title (and subtitle) on the left. */
const ROW = "flex min-h-[3.75rem] w-full min-w-0 flex-wrap items-center gap-3 py-2";

/** Mirrors SettingsScreen: profile card and Sign out on the left; Flock and App cards on the right. */
export default function Loading() {
  return (
    <SkeletonPage label="Loading settings…">
      <SkeletonHeader subtitle="w-44" title="w-36" />
      <div className="flex min-w-0 flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
          <div className="flex min-w-0 flex-col items-center gap-2.5 rounded-[24px] border border-hs-border bg-hs-surface p-5">
            <Bone className="size-[72px] rounded-full" />
            <TextBone line="h-7" className="w-32" center />
            <TextBone line="h-5" className="w-44" center />
            <Bone className="h-11 w-28 rounded-full" />
          </div>
          <Bone className="h-[3.25rem] w-full rounded-full" />
        </div>
        <div className="flex min-w-0 flex-[1.8_1_460px] flex-col gap-5">
          <SkeletonCard title="w-14" className="!gap-1">
            <div className={ROW}>
              <div className="flex min-w-0 flex-[1_1_10rem] flex-col">
                <TextBone line="h-[22px]" className="w-28" />
                <TextBone line="h-5" className="w-44" />
              </div>
              <TextBone line="h-5" className="w-24" />
            </div>
          </SkeletonCard>
          <SkeletonCard title="w-12" className="!gap-1">
            <div className={ROW}>
              <div className="flex min-w-0 flex-[1_1_10rem] flex-col">
                <TextBone line="h-[22px]" className="w-24" />
              </div>
              <SegmentedBone count={3} />
            </div>
          </SkeletonCard>
        </div>
      </div>
    </SkeletonPage>
  );
}
