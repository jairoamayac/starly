import { StrictMode, Suspense, lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import Treasury from "./treasury/Treasury";
import "./styles.css";

// The treasury is the product. Cash in and out (the Build Your Bridge app) lives at #bridge.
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
