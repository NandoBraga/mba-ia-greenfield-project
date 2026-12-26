import { NextResponse } from "next/server";
import { upstream } from "@/lib/api/upstream";
import { getSession } from "@/lib/auth/session";
import type { StartUploadDto, ApiErrorEnvelope } from "@/lib/api/contracts";

export async function POST(request: Request) {
  const session = await getSession();
  const { data, error, response } = await upstream.POST("/videos/uploads", { body: (await request.json()) as never, headers: { authorization: `Bearer ${session.accessToken}` } });
  if (error) return NextResponse.json<ApiErrorEnvelope>(error as ApiErrorEnvelope, { status: (response as Response).status });
  return NextResponse.json(data, { status: 201 });
}
