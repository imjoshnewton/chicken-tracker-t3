import { AuthShell } from "@components/auth/AuthShell";
import { SignUpForm } from "@components/auth/SignUpForm";

import { getDefaultSignUpRedirect } from "@lib/auth-redirect";

export const metadata = {
  title: "FlockNerd - Create account",
};

export default function Page() {
  return (
    <AuthShell>
      <SignUpForm redirectUrl={getDefaultSignUpRedirect()} />
    </AuthShell>
  );
}
