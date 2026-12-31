import { NextResponse } from "next/server";
import { createRoom, errorMessage } from "@/server/rooms";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { nickname?: unknown; mode?: unknown; robots?: unknown };
    const created = await createRoom(body.nickname, body.mode, body.robots === true);
    return NextResponse.json(created);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: errorMessage(error) }, { status: 400 });
  }
}
