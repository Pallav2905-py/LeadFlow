import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { auth } from "@/lib/auth";
import { AppShell } from "@/components/layout/app-shell";
import { SIDEBAR_COOKIE } from "@/components/layout/nav-items";
import { env } from "@/lib/env";

/**
 * Every dashboard page renders inside this layout.
 * Second layer of route protection: the session is checked on the server
 * (and the user re-read from the database, so deactivated users are blocked).
 */
export default async function DashboardLayout({ children }) {
  const user = await getCurrentUser();
  if (!user) {
    // A session for a deactivated/removed user must be cleared, or the proxy
    // would bounce between /login and /dashboard.
    const session = await auth();
    redirect(session ? "/logout" : "/login");
  }

  const cookieStore = await cookies();
  const collapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed";

  return (
    <AppShell
      user={{ id: user.id, name: user.name, email: user.email, role: user.role }}
      initialCollapsed={collapsed}
      maxRecordingMb={env.MAX_RECORDING_MB}
    >
      {children}
    </AppShell>
  );
}
