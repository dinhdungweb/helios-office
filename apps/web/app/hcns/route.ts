import { redirect } from "next/navigation";

export function GET() {
  redirect("/apps/personnel/board?tab=summary");
}
