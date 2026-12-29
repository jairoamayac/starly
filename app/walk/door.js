// Stands in for ../../account in the walk: the same door, with a key derived from the email and
// a code that is always 123456. It never leaves this test.
const nap = (ms) => new Promise((r) => setTimeout(r, ms)),
  B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** A public key written as Stellar does: version, key and checksum, in base 32. */
function addressOf(pub) {
  const b = [48, ...pub];
  let crc = 0,
    bits = 0,
    n = 0,
    out = "";
  for (const x of b) {
    crc ^= x << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  for (const x of [...b, crc & 255, crc >> 8]) {
    bits = (bits << 8) | x;
    n += 8;
    while (n >= 5) {
      out += B32[(bits >> (n - 5)) & 31];
      n -= 5;
    }
    bits &= (1 << n) - 1;
  }
  return out;
}
async function account(email) {
  const seed = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`walk:${email}`)));
  const pkcs8 = Uint8Array.from([0x30, 0x2e, 2, 1, 0, 0x30, 5, 6, 3, 0x2b, 0x65, 0x70, 4, 0x22, 4, 0x20, ...seed]);
  const key = await crypto.subtle.importKey("pkcs8", pkcs8, "Ed25519", true, ["sign"]),
    { x } = await crypto.subtle.exportKey("jwk", key);
  const pub = Uint8Array.from(atob(x.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  return {
    address: addressOf(pub),
    email,
    sign: async (hash) => {
      await nap(300);
      return new Uint8Array(await crypto.subtle.sign("Ed25519", key, hash));
    },
  };
}
let asked;
export const open = async () => ({
  sendCode: async (email) => {
    await nap(200);
    if (email.startsWith("bad")) throw new Error("no such email");
    asked = email;
  },
  enter: async (code) => {
    await nap(200);
    if (code !== "123456") throw new Error("wrong code");
    localStorage.setItem("walk_in", asked);
    return account(asked);
  },
  who: async () => {
    const email = localStorage.getItem("walk_in");
    return email ? account(email) : null;
  },
  leave: async () => localStorage.removeItem("walk_in"),
  // Google takes the page away and brings it back with something in the address.
  google: async () => {
    localStorage.setItem("walk_in", localStorage.getItem("walk_google"));
    location.href = `${location.pathname}?privy_oauth_state=walk&privy_oauth_provider=google&privy_oauth_code=walk`;
  },
  back: async () => {
    await nap(300);
    return account(localStorage.getItem("walk_in"));
  },
});
