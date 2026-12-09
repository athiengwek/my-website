import { verifyMediaSession } from "./_media-auth.js";

export async function onRequestPost({ request, env }) {
    const session = await verifyMediaSession(request, env);

    if (!session) {
        return new Response(JSON.stringify({ error: "Unauthorised" }), {
            status: 401,
        });
    }

    try {
        const formData = await request.formData();
        const file = formData.get("file");

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/avif",
            "image/gif",
        ];

        if (!file || typeof file.arrayBuffer !== "function") {
            return new Response(
                JSON.stringify({ error: "No valid file uploaded" }),
                { status: 400 },
            );
        }

        if (!allowedTypes.includes(file.type)) {
            return new Response(
                JSON.stringify({ error: "Unsupported image format" }),
                { status: 415 },
            );
        }

        if (file.size > 25 * 1024 * 1024) {
            return new Response(
                JSON.stringify({ error: "Image exceeds the 25 MB limit" }),
                { status: 413 },
            );
        }

        const extensions = {
            "image/jpeg": "jpg",
            "image/png": "png",
            "image/webp": "webp",
            "image/avif": "avif",
            "image/gif": "gif",
        };

        const originalName = file.name
            .split(/[\\/]/)
            .pop()
            .replace(/\.[^.]+$/, "");

        const safeName =
            originalName
                .normalize("NFKD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-+|-+$/g, "") || "image";

        const extension = extensions[file.type];
        let filename = `${safeName}.${extension}`;
        let suffix = 2;

        while (await env.MEDIA.head(filename)) {
            filename = `${safeName}-${suffix}.${extension}`;
            suffix++;
        }

        await env.MEDIA.put(filename, await file.arrayBuffer(), {
            httpMetadata: {
                contentType: file.type,
            },
        });

        const publicUrl = `https://${env.R2_BUCKET_DOMAIN}/${filename}`;

        return new Response(JSON.stringify({ url: publicUrl, key: filename }), {
            headers: {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
            },
        });
    } catch (error) {
        console.error("R2 upload failed:", error);

        return new Response(
            JSON.stringify({ error: "Could not upload image" }),
            { status: 500 },
        );
    }
}
