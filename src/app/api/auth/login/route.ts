import { cookies } from "next/headers";
import { z } from "zod";
import { body, handler, HttpError } from "@/lib/api";
import { SESSION_COOKIE, SESSION_MAX_AGE, authEnabled, checkPassword, createSessionToken } from "@/lib/auth";

export const POST = handler(async (req: Request) => {
  if (!authEnabled()) return Response.json({ ok: true });
  const { password } = await body(req, z.object({ password: z.string().max(200) }));
  if (!(await checkPassword(password))) {
    await new Promise((r) => setTimeout(r, 600)); // ralentit les essais
    throw new HttpError(401, "Mot de passe incorrect");
  }
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return Response.json({ ok: true });
});
