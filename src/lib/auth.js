import "server-only";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";

import { authConfig } from "@/lib/auth.config";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation/auth";
import { checkRateLimit, resetRateLimit, LIMITS } from "@/lib/rate-limit";

let dummyHash;
/** A real bcrypt hash compared against when the email does not exist. */
function getDummyHash() {
  dummyHash ??= bcrypt.hashSync("leadflow-timing-guard", 10);
  return dummyHash;
}

class InvalidCredentials extends CredentialsSignin {
  code = "invalid_credentials";
}
class TooManyAttempts extends CredentialsSignin {
  code = "rate_limited";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) throw new InvalidCredentials();
        const { email, password } = parsed.data;

        const rateKey = `login:${email}`;
        const { allowed } = checkRateLimit(rateKey, LIMITS.login.limit, LIMITS.login.windowMs);
        if (!allowed) throw new TooManyAttempts();

        const user = await prisma.user.findUnique({ where: { email } });
        // Always run bcrypt so response time does not reveal whether the email exists.
        const hash = user?.passwordHash ?? getDummyHash();
        const valid = await bcrypt.compare(password, hash);
        if (!user || !valid || !user.isActive) throw new InvalidCredentials();

        resetRateLimit(rateKey);
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          organizationId: user.organizationId,
        };
      },
    }),
  ],
});
