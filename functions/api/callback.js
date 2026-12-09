function renderBody(status, content) {
    const payload = JSON.stringify(content).replace(/</g, "\\u003c");

    return `
    <script>
      const receiveMessage = (message) => {
        if (message.source !== window.opener) return;
        if (message.origin !== window.location.origin) return;

        window.opener.postMessage(
          'authorization:github:${status}:${payload}',
          message.origin
        );

        window.removeEventListener("message", receiveMessage, false);
      };

      window.addEventListener("message", receiveMessage, false);
      window.opener.postMessage("authorizing:github", window.location.origin);
    </script>
  `;
}

async function createSession(username, secret) {
    const payload = btoa(
        JSON.stringify({
            sub: username,
            exp: Math.floor(Date.now() / 1000) + 3600,
        }),
    )
        .replace(/=/g, "")
        .replace(/\+/g, "-")
        .replace(/\//g, "_");

    const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
    );

    const signature = await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(payload),
    );

    const encodedSignature = btoa(
        String.fromCharCode(...new Uint8Array(signature)),
    )
        .replace(/=/g, "")
        .replace(/\+/g, "-")
        .replace(/\//g, "_");

    return `${payload}.${encodedSignature}`;
}

export async function onRequest({ request, env }) {
    const url = new URL(request.url);
    const cookies = request.headers.get("Cookie") || "";

    const stateCookie = cookies
        .split(";")
        .map((cookie) => cookie.trim())
        .find((cookie) => cookie.startsWith("oauth_state="));

    const expectedState = stateCookie?.slice("oauth_state=".length);
    const receivedState = url.searchParams.get("state");
    const code = url.searchParams.get("code");

    const secure = url.protocol === "https:" ? "; Secure" : "";

    const headers = {
        "Content-Type": "text/html;charset=UTF-8",
        "Cache-Control": "no-store",
        "Set-Cookie": `oauth_state=; HttpOnly; SameSite=Lax; Path=/api; Max-Age=0${secure}`,
    };

    const respond = (status, content, httpStatus, extraHeaders = {}) => {
        const responseHeaders = new Headers(headers);

        for (const [name, value] of Object.entries(extraHeaders)) {
            if (name.toLowerCase() === "set-cookie") {
                responseHeaders.append(name, value);
            } else {
                responseHeaders.set(name, value);
            }
        }

        return new Response(renderBody(status, content), {
            status: httpStatus,
            headers: responseHeaders,
        });
    };

    if (!expectedState || !receivedState || expectedState !== receivedState) {
        return respond(
            "error",
            {
                error: "Invalid OAuth state. Please sign in again.",
            },
            400,
        );
    }

    if (!code) {
        return respond(
            "error",
            {
                error: "GitHub did not return an authorisation code.",
            },
            400,
        );
    }

    try {
        const tokenResponse = await fetch(
            "https://github.com/login/oauth/access_token",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "User-Agent": "my-website",
                },
                body: JSON.stringify({
                    client_id: env.GITHUB_CLIENT_ID,
                    client_secret: env.GITHUB_CLIENT_SECRET,
                    code,
                }),
            },
        );

        const tokenResult = await tokenResponse.json();

        if (
            !tokenResponse.ok ||
            tokenResult.error ||
            !tokenResult.access_token
        ) {
            return respond(
                "error",
                {
                    error: "GitHub authentication failed.",
                },
                401,
            );
        }

        const userResponse = await fetch("https://api.github.com/user", {
            headers: {
                Authorization: `Bearer ${tokenResult.access_token}`,
                Accept: "application/vnd.github+json",
                "User-Agent": "my-website",
            },
        });

        if (!userResponse.ok) {
            return respond(
                "error",
                {
                    error: "Could not verify your GitHub account.",
                },
                401,
            );
        }

        const user = await userResponse.json();
        const username = user.login?.toLowerCase();

        if (!username) {
            return respond(
                "error",
                {
                    error: "Could not identify your GitHub account.",
                },
                401,
            );
        }

        const repoResponse = await fetch(
            "https://api.github.com/repos/athiengwek/my-website",
            {
                headers: {
                    Authorization: `Bearer ${tokenResult.access_token}`,
                    Accept: "application/vnd.github+json",
                    "X-GitHub-Api-Version": "2022-11-28",
                    "User-Agent": "my-website",
                },
            },
        );

        if (!repoResponse.ok) {
            return respond(
                "error",
                {
                    error: "Could not verify GitHub repository permissions.",
                },
                503,
            );
        }

        const repository = await repoResponse.json();

        if (repository.permissions?.push !== true) {
            return respond(
                "error",
                {
                    error: "You need write access to the website repository to manage media.",
                },
                403,
            );
        }
        if (!env.R2_MEDIA_SESSION_SECRET) {
            throw new Error("Missing R2_MEDIA_SESSION_SECRET");
        }

        const session = await createSession(
            username,
            env.R2_MEDIA_SESSION_SECRET,
        );

        return respond(
            "success",
            {
                token: tokenResult.access_token,
                provider: "github",
            },
            200,
            {
                "Set-Cookie": `r2_media_session=${session}; HttpOnly; SameSite=Lax; Path=/api; Max-Age=3600${secure}`,
            },
        );
    } catch (error) {
        console.error(error);

        return respond(
            "error",
            {
                error: "Authentication failed.",
            },
            500,
        );
    }
}
