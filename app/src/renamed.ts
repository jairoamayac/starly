// The product was called Upbeat until 30 December 2026. What a browser saved under that name moves to
// the new one, so nobody loses a treasury. It has to be the first import of the page.
for (const old of Object.keys(localStorage).filter((k) => k.startsWith("upbeat_"))) {
  const now = old.replace("upbeat_", "starly_");
  if (localStorage.getItem(now) === null) localStorage.setItem(now, localStorage.getItem(old)!);
  localStorage.removeItem(old);
}

export {};
