import { signOut } from "@/lib/auth";

/**
 * Clears the session cookie and returns to the login page.
 * Used when a session exists but the user can no longer sign in
 * (deactivated, deleted, or the database was reset).
 */
export async function GET() {
  await signOut({ redirectTo: "/login?reason=session" });
}
