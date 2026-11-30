import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/betterAuth";

export const { GET, POST } = toNextJsHandler(getAuth());
