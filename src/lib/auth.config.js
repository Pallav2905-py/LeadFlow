/**
 * Auth.js settings shared by the full auth setup (src/lib/auth.js) and the
 * route-protection proxy (src/proxy.js). It must not import Prisma or bcrypt,
 * so the proxy stays light.
 */
export const authConfig = {
  secret: process.env.NEXTAUTH_SECRET,
  // Local development runs on localhost; trust the Host header.
  trustHost: true,
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  pages: { signIn: "/login" },
  providers: [],
  callbacks: {
    /** Copy our user fields into the JWT when the user signs in. */
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.email = user.email;
        token.role = user.role;
        token.organizationId = user.organizationId;
      }
      return token;
    },
    /** Expose the same fields on session.user. */
    session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id;
        session.user.name = token.name;
        session.user.email = token.email;
        session.user.role = token.role;
        session.user.organizationId = token.organizationId;
      }
      return session;
    },
  },
};
