const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

// 48-bit timestamp (10 chars) + 80 random bits (16 chars), Crockford base32.
export function ulid(now = Date.now()) {
  let t = now;
  let time = "";
  for (let i = 0; i < 10; i++) {
    time = ALPHABET[t % 32] + time;
    t = Math.floor(t / 32);
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let rand = "";
  for (const b of bytes) rand += ALPHABET[b & 31];
  return time + rand;
}
