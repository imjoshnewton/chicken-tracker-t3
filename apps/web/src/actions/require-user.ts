import { currentUsr } from "@lib/auth";

/**
 * The signed-in user's database id. Server actions are reachable by POST from
 * any route, so every action that touches user data calls this first and never
 * trusts a userId sent by the client.
 */
export async function requireUserId(): Promise<string> {
  const user = await currentUsr();
  if (!user?.id) {
    throw new Error("Unauthorized");
  }
  return user.id;
}
