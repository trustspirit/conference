// Collaboration tokens are verified by infra/hocuspocus/server.mjs; keep both in sync.
// Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256(secret, encoded payload)).

export const COLLAB_ROOM_PATTERN = /^flora:[A-Za-z0-9_-]{1,64}$/;

// The provider requests a fresh token on every (re)connect, so tokens only need to
// outlive a single handshake.
const TOKEN_TTL_SECONDS = 120;

export async function signCollabToken(
  secret: string,
  userId: string,
  documentName: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const payload = base64Url(encoder.encode(JSON.stringify({
    v: 1,
    sub: userId,
    doc: documentName,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  })));
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return `${payload}.${base64Url(new Uint8Array(signature))}`;
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
