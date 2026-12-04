/**
 * /reports/axle.energy/audit/proposal — Basic Auth gate.
 * Private client report. No indexing, no cache, no analytics.
 * Passwords come from Pages secrets. Missing or empty secrets fail closed.
 */
const REALM = "Axle Energy audit";
const PREFIX = "/reports/axle.energy/audit/proposal";

function safeEqual(a, b) {
  const len = Math.max(a.length, b.length);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function allowed(env) {
  return [
    ["peter.kirby@axle.energy", env.AXLE_AUDIT_PETER_PASS || ""],
    ["jack@social-surge.co.uk", env.AXLE_AUDIT_JACK_PASS || ""],
  ];
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path !== PREFIX && !path.startsWith(PREFIX + "/")) {
    return context.next();
  }

  const header = context.request.headers.get("Authorization") || "";
  let ok = false;
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      const idx = decoded.indexOf(":");
      const user = decoded.slice(0, idx).trim().toLowerCase();
      const pass = decoded.slice(idx + 1);
      ok = allowed(context.env).some(([email, expected]) =>
        expected.length > 0 && safeEqual(user, email) && safeEqual(pass, expected)
      );
    } catch (e) {
      ok = false;
    }
  }

  if (!ok) {
    return new Response("Authentication required", {
      status: 401,
      headers: {
        "WWW-Authenticate": `Basic realm="${REALM}", charset="UTF-8"`,
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "Referrer-Policy": "no-referrer",
      },
    });
  }

  const response = await context.next();
  const r = new Response(response.body, response);
  r.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  r.headers.set("Cache-Control", "no-store, private");
  r.headers.set("Referrer-Policy", "no-referrer");
  return r;
}
