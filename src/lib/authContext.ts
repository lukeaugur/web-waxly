import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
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

/**
 * Parses a JSON request body and validates it against a Zod schema, returning a
 * standardized 400 NextResponse on malformed JSON or validation failure.
 */
export async function parseValidatedBody<TSchema extends z.ZodTypeAny>(
  request: Request,
  schema: TSchema
): Promise<{ ok: true; data: z.infer<TSchema> } | { ok: false; response: NextResponse }> {
  const jsonResult = await parseJsonRequest(request);
  if (!jsonResult.ok) return jsonResult;

  const parsed = schema.safeParse(jsonResult.data);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Validation failed", issues: z.flattenError(parsed.error) },
        { status: 400 }
      ),
    };
  }

  return { ok: true, data: parsed.data };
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
      // Never swallow unexpected 500s silently when logTag is omitted.
      const resolvedTag = logTag ?? "api/untagged";
      logger.error(resolvedTag, `${request?.method ?? "REQUEST"} failed`, error);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
  };
}
