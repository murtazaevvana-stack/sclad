import { NextResponse } from "next/server";
import { connection } from "next/server";
import { auth } from "@/lib/auth/server";
import { getCachedDashboard } from "@/lib/cached-data";

export async function GET() {
  await connection();
  const { data: session } = await auth.getSession();
  const ownerId = session?.user?.id;
  if (!ownerId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await getCachedDashboard(ownerId));
}
