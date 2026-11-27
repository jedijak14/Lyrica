import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { verifySessionToken } from "@/lib/server-store";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get("lyrica_session")?.value;
  const user = verifySessionToken(token);
  return NextResponse.json({ user });
}
