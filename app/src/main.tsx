import { StrictMode, Suspense, lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import Treasury from "./treasury/Treasury";

// The treasury is the product. Cash in and out, an earlier module, lives at #bridge.
const Bridge = lazy(() => import("./App"));
const isBridge = () => /^#(bridge|docs)/.test(location.hash);

function Root() {
  const [bridge, setBridge] = useState(isBridge);
  useEffect(() => {
    const on = () => { setBridge(isBridge()); scrollTo(0, 0); };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return bridge ? <Suspense fallback={null}><Bridge /></Suspense> : <Treasury />;
}

// After a new version is published, a page left open asks for files that are gone. Reload it, once.
addEventListener("vite:preloadError", () => {
  if (!navigator.onLine || sessionStorage.getItem("reloaded")) return;
  sessionStorage.setItem("reloaded", "1");
  location.reload();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
