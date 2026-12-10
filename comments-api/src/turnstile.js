const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Only called when the Worker has a TURNSTILE_SECRET. Any failure counts as "not verified".
export async function verifyTurnstile(secret, token, ip) {
  if (!token || typeof token !== "string") return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip && ip !== "unknown") body.set("remoteip", ip);
    const res = await fetch(VERIFY_URL, { method: "POST", body });
    if (!res.ok) return false;
    const data = await res.json();
    return data?.success === true;
  } catch {
    return false;
  }
}
