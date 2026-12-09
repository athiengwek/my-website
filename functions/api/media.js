import { verifyMediaSession } from "./_media-auth.js";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export async function onRequestGet({ request, env }) {
  const session = await verifyMediaSession(request, env);

  if (!session) {
    return json({ error: "Unauthorised" }, 401);
  }

  try {
    const url = new URL(request.url);
    const cursor = url.searchParams.get("cursor");

    const result = await env.MEDIA.list({
      limit: 100,
      ...(cursor ? { cursor } : {}),
    });

    const files = result.objects.map((object) => ({
      key: object.key,
      url: `https://${env.R2_BUCKET_DOMAIN}/${object.key
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      name: object.key.split("/").pop(),
      size: object.size,
      lastModified: object.uploaded?.toISOString() || null,
    }));

    return json({
      files,
      nextCursor: result.truncated ? result.cursor : null,
    });
  } catch (error) {
    console.error("R2 listing failed:", error);
    return json({ error: "Could not list media files" }, 500);
  }
}

export async function onRequestDelete({ request, env }) {
  const session = await verifyMediaSession(request, env);

  if (!session) {
    return json({ error: "Unauthorised" }, 401);
  }

  try {
    const { key } = await request.json();

    if (
      typeof key !== "string" ||
      !key ||
      key.startsWith("/") ||
      key.includes("..") ||
      key.includes("\\")
    ) {
      return json({ error: "Invalid media key" }, 400);
    }

    await env.MEDIA.delete(key);

    return json({ success: true });
  } catch (error) {
    console.error("R2 deletion failed:", error);
    return json({ error: "Could not delete media file" }, 500);
  }
}