import { redirect } from "next/navigation";
import { LoginView } from "@/components/LoginView";
import { getServerSession, isGoogleAuthConfigured } from "@/lib/betterAuth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const session = await getServerSession();
  if (session?.user) {
    redirect("/");
  }

  return <LoginView googleEnabled={isGoogleAuthConfigured()} />;
}
