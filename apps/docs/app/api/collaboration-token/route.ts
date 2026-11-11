import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { COLLAB_ROOM_PATTERN, signCollabToken } from "../../collab-token";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getChatGPTUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const documentName = new URL(request.url).searchParams.get("document");
  if (!documentName || !COLLAB_ROOM_PATTERN.test(documentName)) {
    return Response.json({ error: "Invalid document" }, { status: 400 });
  }
  // The shared secret never leaves the server: the browser only receives a short-lived
  // token bound to this user and this document.
  const secret = env.COLLAB_TOKEN;
  if (!secret) return Response.json({ error: "Collaboration is not configured" }, { status: 503 });
  const token = await signCollabToken(secret, user.userId, documentName);
  return Response.json({ token }, { headers: { "Cache-Control": "no-store" } });
}
