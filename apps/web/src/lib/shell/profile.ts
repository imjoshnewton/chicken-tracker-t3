import { displayableImage, profileInitial, profileName } from "@flocknerd/shared";

export type ShellProfile = { name: string; initial: string; image: string | null };

/**
 * The signed-in person as the app shows them: the app's own (DB) name, else Clerk's full name,
 * else the email; the stored photo when it is an http(s) URL.
 */
export function shellProfile(
  dbUser: { name: string | null; image: string | null; email: string | null },
  clerkFullName: string | null,
): ShellProfile {
  const name = profileName({ fullName: dbUser.name ?? clerkFullName, firstName: null, email: dbUser.email });
  return { name, initial: profileInitial(name), image: displayableImage(dbUser.image) };
}
