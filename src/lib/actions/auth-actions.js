"use server";

import { AuthError } from "next-auth";
import { headers } from "next/headers";
import { signIn, signOut } from "@/lib/auth";
import { loginSchema, registerSchema } from "@/lib/validation/auth";
import { registerOrganization } from "@/services/user.service";
import { checkRateLimit, LIMITS } from "@/lib/rate-limit";
import { AppError } from "@/lib/errors";

/** Only allow same-site relative redirects (prevents open redirects). */
function safeCallbackUrl(url) {
  if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//") || url.startsWith("/\\")) {
    return "/dashboard";
  }
  if (url.startsWith("/login") || url.startsWith("/register") || url.startsWith("/api")) return "/dashboard";
  return url;
}

function authErrorMessage(error) {
  if (error?.code === "rate_limited") return "Too many sign-in attempts. Please wait a few minutes and try again.";
  return "Invalid email or password.";
}

/** Sign in with email + password. Redirects on success, returns { error } otherwise. */
export async function loginAction(values, callbackUrl) {
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) return { error: "Invalid email or password." };
  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: safeCallbackUrl(callbackUrl),
    });
  } catch (error) {
    if (error instanceof AuthError) return { error: authErrorMessage(error) };
    throw error; // NEXT_REDIRECT must propagate
  }
  return { error: null };
}

/** Create an organization + admin account, then sign in. */
export async function registerAction(values) {
  const parsed = registerSchema.safeParse(values);
  if (!parsed.success) {
    const fields = {};
    for (const issue of parsed.error.issues) fields[issue.path.join(".")] ??= issue.message;
    return { error: "Please check the highlighted fields.", fields };
  }

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const { allowed } = checkRateLimit(`register:${ip}`, LIMITS.register.limit, LIMITS.register.windowMs);
  if (!allowed) return { error: "Too many sign-ups from this network. Please try again later." };

  try {
    await registerOrganization(parsed.data);
  } catch (error) {
    if (error instanceof AppError) {
      return { error: error.message, fields: error.code === "CONFLICT" ? { email: error.message } : undefined };
    }
    console.error("[register] failed", error?.name, error?.code ?? "");
    return { error: "Could not create the account. Check the database connection and try again." };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/dashboard",
    });
  } catch (error) {
    if (error instanceof AuthError) return { error: "Account created. Please sign in." };
    throw error;
  }
  return { error: null };
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
