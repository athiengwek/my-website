export async function onRequest({ request, env }) {
  try {
    const url = new URL(request.url);

    const state = crypto.randomUUID();

    const redirectUrl = new URL(
      "https://github.com/login/oauth/authorize"
    );

    redirectUrl.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
    redirectUrl.searchParams.set(
      "redirect_uri",
      `${url.origin}/api/callback`
    );
    redirectUrl.searchParams.set("scope", "public_repo");
    redirectUrl.searchParams.set("state", state);

    const secure = url.protocol === "https:" ? "; Secure" : "";

    return new Response(null, {
      status: 302,
      headers: {
        Location: redirectUrl.href,
        "Set-Cookie": `oauth_state=${state}; HttpOnly; SameSite=Lax; Path=/api; Max-Age=600${secure}`,
      },
    });
  } catch (error) {
    console.error(error);
    return new Response(error.message, { status: 500 });
  }
}
