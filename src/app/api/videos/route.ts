import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  deleteUserVideo,
  listUserVideos,
  saveUserVideo,
  verifySessionToken,
} from "@/lib/server-store";
import type { SavedLyricVideo } from "@/lib/types";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get("lyrica_session")?.value;
  const user = verifySessionToken(token);

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const videos = listUserVideos(user.id);
  return NextResponse.json({ videos });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("lyrica_session")?.value;
  const user = verifySessionToken(token);

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as SavedLyricVideo;
    const saved = saveUserVideo({
      ...body,
      userId: user.id,
      createdAt: body.createdAt || new Date().toISOString(),
    });
    return NextResponse.json({ video: saved });
  } catch {
    return NextResponse.json({ error: "Invalid video payload" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("lyrica_session")?.value;
  const user = verifySessionToken(token);

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing video id" }, { status: 400 });
  }

  const removed = deleteUserVideo(user.id, id);
  return NextResponse.json({ removed });
}
