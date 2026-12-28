import { NextResponse } from "next/server";
import { upstream } from "@/lib/api/upstream";
import { getSession } from "@/lib/auth/session";
import type { ApiErrorEnvelope } from "@/lib/api/contracts";

async function auth() { const session = await getSession(); return { authorization: `Bearer ${session.accessToken}` }; }
export async function GET(_request: Request, context: { params: Promise<{ sessionId: string }> }) { const { sessionId } = await context.params; const { data, error, response } = await upstream.GET("/videos/uploads/{sessionId}", { params: { path: { sessionId } }, headers: await auth() }); if (error) return NextResponse.json<ApiErrorEnvelope>(error as ApiErrorEnvelope, { status: (response as Response).status }); return NextResponse.json(data, { status: 200 }); }
export async function DELETE(_request: Request, context: { params: Promise<{ sessionId: string }> }) { const { sessionId } = await context.params; const { data, error, response } = await upstream.DELETE("/videos/uploads/{sessionId}", { params: { path: { sessionId } }, headers: await auth() }); if (error) return NextResponse.json<ApiErrorEnvelope>(error as ApiErrorEnvelope, { status: (response as Response).status }); return new NextResponse(data ? JSON.stringify(data) : null, { status: 204 }); }
