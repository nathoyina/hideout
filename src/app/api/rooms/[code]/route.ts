import { NextResponse } from "next/server";
import { errorMessage, joinRoom, readRoom } from "@/server/rooms";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    const token = new URL(request.url).searchParams.get("token") ?? "";
    const view = await readRoom(code, token);
    return NextResponse.json({ view }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: errorMessage(error) }, { status: 400 });
  }
}

export async function POST(request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    const body = (await request.json()) as { nickname?: unknown; spectator?: unknown };
    const joined = await joinRoom(code, body.nickname, body.spectator === true);
    return NextResponse.json(joined);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: errorMessage(error) }, { status: 400 });
  }
}
