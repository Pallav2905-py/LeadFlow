import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * The signed-in user, re-read from the database once per request.
 * Reading from the DB (not only the JWT) means a deactivated user or a role
 * change takes effect immediately. Returns null when signed out or inactive.
 */
export const getCurrentUser = cache(async () => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id || !/^[a-f0-9]{24}$/i.test(id)) return null;

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isActive: true,
      organizationId: true,
      organization: { select: { name: true } },
    },
  });
  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId,
    organizationName: user.organization?.name ?? "",
  };
});

/**
 * For Server Component pages: the signed-in user, or a redirect.
 * (Layouts and pages render in parallel, so pages must check too.)
 */
export async function requirePageUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
