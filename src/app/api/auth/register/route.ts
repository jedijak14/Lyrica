import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { registerAccount, signSessionToken } from "@/lib/server-store";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email || "");
    const password = String(body.password || "");
    const displayName = String(body.displayName || "");

    const result = registerAccount(email, password, displayName);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    const token = signSessionToken(result.user);
    const cookieStore = await cookies();
    cookieStore.set("lyrica_session", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return NextResponse.json({ user: result.user });
  } catch {
    return NextResponse.json(
      { error: "Failed to create account. Please try again." },
      { status: 500 }
    );
  }
}
