import { LoginForm } from "@/components/auth/login-form";

export const metadata = { title: "Sign in" };

const NOTICES = {
  session: "Your session has ended. Please sign in again.",
};

export default async function LoginPage({ searchParams }) {
  const params = await searchParams;
  const callbackUrl = typeof params.callbackUrl === "string" ? params.callbackUrl : "/dashboard";
  const notice = NOTICES[params.reason] ?? null;
  return <LoginForm callbackUrl={callbackUrl} notice={notice} />;
}
