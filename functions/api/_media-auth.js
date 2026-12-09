
function decodeBase64Url(value) {
  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");

  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

export async function verifyMediaSession(request, env) {
  const cookies = request.headers.get("Cookie") || "";

  const cookie = cookies
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("r2_media_session="));

  if (!cookie || !env.R2_MEDIA_SESSION_SECRET) {
    return null;
  }

  const session = cookie.slice("r2_media_session=".length);
  const parts = session.split(".");

  if (parts.length !== 2) {
    return null;
  }

  const [payload, signature] = parts;

  try {
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(env.R2_MEDIA_SESSION_SECRET),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(signature),
      new TextEncoder().encode(payload)
    );

    if (!valid) {
      return null;
    }

    const claims = JSON.parse(
      new TextDecoder().decode(decodeBase64Url(payload))
    );

    if (
      !claims.sub ||
      !claims.exp ||
      claims.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return claims;
  } catch (error) {
    console.error("Media session validation failed:", error);
    return null;
  }
}
