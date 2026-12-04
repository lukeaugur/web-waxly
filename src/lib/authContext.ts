import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/betterAuth";
import { logger } from "@/lib/logger";

export async function getRequestUserId(request?: Request): Promise<string | null> {
  try {
    const reqHeaders = request ? request.headers : await headers();
    const session = await getAuth().api.getSession({ headers: reqHeaders });
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

export function unauthorizedResponse() {
  return NextResponse.json({ error: "Authentication required" }, { status: 401 });
}

/**
 * Parses a JSON request body safely, returning a 400 NextResponse on malformed JSON.
 */
export async function parseJsonRequest(
  request: Request
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 }),
    };
  }
}

export function withAuth<TReq extends Request = Request, TArgs extends unknown[] = []>(
  handler: (request: TReq, userId: string, ...args: TArgs) => Promise<Response> | Response,
  logTag?: string
) {
  return async (request: TReq, ...args: TArgs): Promise<Response> => {
    const userId = await getRequestUserId(request);
    if (!userId) return unauthorizedResponse();
    try {
      return await handler(request, userId, ...args);
    } catch (error) {
      if (logTag) {
        logger.error(logTag, `${request?.method ?? "REQUEST"} failed`, error);
      }
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  };
}
