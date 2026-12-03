import { AuthShell } from "@components/auth/AuthShell";
import { SignInForm } from "@components/auth/SignInForm";

import { getDefaultSignInRedirect } from "@lib/auth-redirect";

export const metadata = {
  title: "FlockNerd - Sign in",
};

interface SignInPageProps {
  params: Promise<Record<string, string | string[] | undefined>>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function Page({ searchParams }: SignInPageProps) {
  const resolvedSearchParams = await searchParams;
  const redirectUrl = getDefaultSignInRedirect(resolvedSearchParams.redirect_url);

  return (
    <AuthShell>
      <SignInForm redirectUrl={redirectUrl} />
    </AuthShell>
  );
}
