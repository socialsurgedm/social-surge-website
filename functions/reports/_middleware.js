/**
 * Private client reports under /reports/.
 * Each path has its own Basic Auth gate. Other paths in this segment pass through.
 * Passwords come from Pages secrets. Missing or empty secrets fail closed.
 */

function safeEqual(a, b) {
  const len = Math.max(a.length, b.length);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

const GATES = [
  {
    prefix: "/reports/axle.energy/audit/proposal",
    realm: "Axle Energy audit",
    users(env) {
      return [
        ["peter.kirby@axle.energy", env.AXLE_AUDIT_PETER_PASS || ""],
        ["jack@social-surge.co.uk", env.AXLE_AUDIT_JACK_PASS || ""],
      ];
    },
  },
  {
    prefix: "/reports/strike.footwear/audit/proposal",
    realm: "Strike Footwear audit",
    users(env) {
      return [
        ["ashley.knight@strike-footwear.com", env.STRIKE_AUDIT_ASHLEY_PASS || ""],
        ["olive@overlandshoes.co.uk", env.STRIKE_AUDIT_OLIVE_PASS || ""],
        ["jack@social-surge.co.uk", env.STRIKE_AUDIT_JACK_PASS || ""],
      ];
    },
  },
];

function gateFor(path) {
  return GATES.find((gate) => path === gate.prefix || path.startsWith(gate.prefix + "/"));
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const gate = gateFor(path);
  if (!gate) return context.next();

  const header = context.request.headers.get("Authorization") || "";
  let ok = false;
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      const idx = decoded.indexOf(":");
      const user = decoded.slice(0, idx).trim().toLowerCase();
      const pass = decoded.slice(idx + 1);
      ok = gate.users(context.env).some(([email, expected]) =>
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
        "WWW-Authenticate": `Basic realm="${gate.realm}", charset="UTF-8"`,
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
