import { Bone, TextBone } from "../homestead/ui/Skeleton";
import { AuthShell } from "./AuthShell";

/** A labelled 48 px input. */
function FieldBone({ label, className = "" }: { label: string; className?: string }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <TextBone line="h-5" className={label} />
      <Bone className="h-12 w-full rounded-[14px]" />
    </div>
  );
}

/**
 * Sign in / sign up while the form loads: the real brand panel, the form column in bones. The status carries
 * `auth-title`, which AuthShell's main is labelled by (the form's h1 takes it over once it renders).
 */
export function AuthFormSkeleton({ label, names = false }: { label: string; names?: boolean }) {
  return (
    <AuthShell>
      <div aria-busy="true" className="flex min-w-0 flex-col gap-3">
        <p id="auth-title" role="status" className="sr-only">
          {label}
        </p>
        <TextBone line="mb-2 h-10" className="w-56" />
        {/* Continue with Apple, Continue with Google, and the "or use email" divider. */}
        <Bone className="h-[3.25rem] w-full rounded-full" />
        <Bone className="h-[3.25rem] w-full rounded-full" />
        <TextBone line="h-7" className="mx-auto w-24" />
        {names ? (
          <div className="flex min-w-0 flex-wrap gap-3">
            <FieldBone label="w-20" className="flex-[1_1_160px]" />
            <FieldBone label="w-20" className="flex-[1_1_160px]" />
          </div>
        ) : null}
        <FieldBone label="w-12" />
        <FieldBone label="w-16" />
        {names ? <TextBone line="h-5" className="w-64" /> : null}
        <Bone className="mt-1 h-[3.25rem] w-full rounded-full" />
        <TextBone line="h-5" className="w-56" />
      </div>
    </AuthShell>
  );
}
