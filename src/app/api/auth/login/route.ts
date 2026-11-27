import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { authenticateAccount, signSessionToken } from "@/lib/server-store";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const email = String(body.email || "");
    const password = String(body.password || "");

    const result = authenticateAccount(email, password);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 401 });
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
      { error: "Failed to sign in. Please try again." },
      { status: 500 }
    );
  }
}
