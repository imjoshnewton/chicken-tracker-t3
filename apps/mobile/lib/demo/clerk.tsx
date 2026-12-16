/**
 * Demo mode's stand-in for `@clerk/clerk-expo` (metro.config.js swaps it in when EXPO_PUBLIC_DEMO=1): always
 * signed in as the demo user, with no Clerk and no network. Covers every name the app imports from the package.
 */
import type { ReactNode } from "react";

const signedOut = async () => {};

const auth = {
  isLoaded: true,
  isSignedIn: true,
  userId: "demo",
  sessionId: "demo",
  getToken: async () => "demo",
  signOut: signedOut,
} as const;

const email = { id: "demo-email", emailAddress: "sam@example.com" };

const user = {
  id: "demo",
  firstName: "Sam",
  lastName: "Rivera",
  fullName: "Sam Rivera",
  username: null,
  imageUrl: "",
  primaryEmailAddress: email,
  emailAddresses: [email],
  externalAccounts: [] as { provider: string }[],
  reload: async () => user,
};

const notInDemo = async (): Promise<never> => {
  throw new Error("Sign-in is off in demo mode");
};

export function ClerkProvider({ children }: { children?: ReactNode; publishableKey?: string; tokenCache?: unknown }) {
  return <>{children}</>;
}

export function ClerkLoaded({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}

export function useAuth() {
  return auth;
}

export function useUser() {
  return { isLoaded: true, isSignedIn: true, user };
}

export function useSignIn() {
  return { isLoaded: true, signIn: { create: notInDemo }, setActive: notInDemo };
}

export function useSignUp() {
  return { isLoaded: true, signUp: { create: notInDemo }, setActive: notInDemo };
}

export function useSSO() {
  return { startSSOFlow: notInDemo };
}

export function useSignInWithApple() {
  return { startAppleAuthenticationFlow: notInDemo };
}
