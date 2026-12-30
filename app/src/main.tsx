import "./renamed";
import { StrictMode, Suspense, lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import Treasury from "./treasury/Treasury";

// The treasury is the product. #bridge, an earlier module, needs its own server (docs/bridge.md),
// so a published page does not have it.
const Bridge = lazy(() => import("./bridge/App"));
const HAS_BRIDGE = import.meta.env.DEV || !!import.meta.env.VITE_API_URL;
const isBridge = () => HAS_BRIDGE && /^#(bridge|docs)/.test(location.hash);

function Root() {
  const [bridge, setBridge] = useState(isBridge);
  useEffect(() => {
    const on = () => {
      setBridge(isBridge());
      scrollTo(0, 0);
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return bridge ? (
    <Suspense fallback={null}>
      <Bridge />
    </Suspense>
  ) : (
    <Treasury />
  );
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
