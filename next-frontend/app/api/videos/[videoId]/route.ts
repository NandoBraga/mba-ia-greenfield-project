import { NextResponse } from "next/server";
import { upstream } from "@/lib/api/upstream";
import { getSession } from "@/lib/auth/session";
import type { ApiErrorEnvelope } from "@/lib/api/contracts";
export async function GET(_request: Request, context: { params: Promise<{ videoId: string }> }) { const { videoId } = await context.params; const session = await getSession(); const { data, error, response } = await upstream.GET("/videos/{videoId}", { params: { path: { videoId } }, headers: { authorization: `Bearer ${session.accessToken}` } }); if (error) return NextResponse.json<ApiErrorEnvelope>(error as ApiErrorEnvelope, { status: (response as Response).status }); return NextResponse.json(data, { status: 200 }); }
