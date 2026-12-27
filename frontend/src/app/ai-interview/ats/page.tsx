import { redirect } from "next/navigation";

export default function LegacyATSRedirectPage() {
  redirect("/ai-interview?tab=1");
}
