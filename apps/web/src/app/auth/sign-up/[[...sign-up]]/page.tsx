import type { Metadata } from "next";

import { noIndex } from "@lib/seo";
import { AuthShell } from "@components/auth/AuthShell";
import { SignUpForm } from "@components/auth/SignUpForm";

import { getDefaultSignUpRedirect } from "@lib/auth-redirect";

export const metadata: Metadata = {
  title: "Create account",
  robots: noIndex,
};

export default function Page() {
  return (
    <AuthShell>
      <SignUpForm redirectUrl={getDefaultSignUpRedirect()} />
    </AuthShell>
  );
}
