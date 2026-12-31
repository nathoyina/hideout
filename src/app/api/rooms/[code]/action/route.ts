import { NextResponse } from "next/server";
import { actRoom, errorMessage } from "@/server/rooms";
import type { ClientAction } from "@/game/types";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await context.params;
    const body = (await request.json()) as { token?: unknown; action?: ClientAction };
    if (!body.action || typeof body.token !== "string") {
      return NextResponse.json({ error: "Missing action" }, { status: 400 });
    }
    const view = await actRoom(code, body.token, body.action);
    return NextResponse.json({ view });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: errorMessage(error) }, { status: 400 });
  }
}
