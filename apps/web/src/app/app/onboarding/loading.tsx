import { Bone, SkeletonPage, TextBone } from "../../../components/homestead/ui/Skeleton";

const CHOICES = [
  { legend: "w-44", pills: ["w-28", "w-36", "w-32"] },
  { legend: "w-48", pills: ["w-32", "w-24", "w-36", "w-28"] },
];

/** Mirrors OnboardingFrame (its own main, no shell): progress, question and choices, then the footer buttons. */
export default function Loading() {
  return (
    <SkeletonPage label="Loading setup…" className="flex min-w-0 justify-center px-4 py-6 wide:px-6 wide:py-10">
      <div className="flex w-full min-w-0 max-w-[920px] flex-col gap-7">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex min-w-0 flex-1 gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Bone key={i} className="h-1.5 flex-1 rounded-[3px]" />
            ))}
          </div>
          <TextBone line="h-5" className="w-10" />
        </div>
        <div className="flex min-w-0 flex-col gap-7">
          <div className="flex min-w-0 flex-wrap items-start gap-8">
            <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
              <TextBone line="h-9 wide:h-12" className="w-4/5" />
              <div className="flex min-w-0 flex-col">
                <TextBone line="h-[21px] wide:h-[25px]" className="w-full" />
                <TextBone line="h-[21px] wide:h-[25px]" className="w-3/4" />
              </div>
            </div>
            <div className="flex min-w-0 flex-[1.3_1_380px] flex-col gap-6">
              {CHOICES.map((c) => (
                <div key={c.legend} className="flex min-w-0 flex-col gap-2">
                  <TextBone line="h-5" className={c.legend} />
                  <div className="flex min-w-0 flex-wrap gap-2">
                    {c.pills.map((w, i) => (
                      <Bone key={i} className={`h-11 rounded-full ${w}`} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 border-t border-hs-border pt-5">
            <TextBone line="h-5" className="w-48" />
            <Bone className="ml-auto h-[3.25rem] w-40 rounded-full" />
          </div>
        </div>
      </div>
    </SkeletonPage>
  );
}
