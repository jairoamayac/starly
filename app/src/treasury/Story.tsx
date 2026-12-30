/**
 * The welcome story. The page scrolls normally and motion.ts turns the scroll position into
 * `story.t`, which the 3D scene follows. A picture of the first scene holds its place until
 * the 3D is ready. Without 3D (or with reduced motion) each chapter
 * shows its own picture instead, and nothing is lost.
 */
import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { COPY, type Lang } from "./copy";
import type { follow } from "./motion";
import { file } from "./store";
import { SKY, type Story as Route } from "./world/path";

const World = lazy(() => import("./world/World"));
const Grain = lazy(() => import("@paper-design/shaders-react").then((m) => ({ default: m.GrainGradient })));
const PICTURES = ["starly", "sleep", "work", "stop", "send"];
const NIGHT = [1, 4]; // chapters with a dark sky
/** Waits for a quiet moment, so nothing here ever delays a tap or the first paint. */
const calm = () =>
  new Promise<void>((ok) =>
    "requestIdleCallback" in window ? requestIdleCallback(() => ok(), { timeout: 1500 }) : setTimeout(ok, 200),
  );
const PHONE = "(max-width: 819px)"; // same limit as the camera in World.tsx

/** If the graphics card gives up, the words stay and the page keeps working. */
class Quiet extends Component<{ children: ReactNode }, { off: boolean }> {
  state = { off: false };
  static getDerivedStateFromError() {
    return { off: true };
  }
  render() {
    return this.state.off ? null : this.props.children;
  }
}

function can3D() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

export function Story({ lang, first, end }: { lang: Lang; first: ReactNode; end: ReactNode }) {
  const c = COPY[lang];
  const [live] = useState(can3D);
  const [near, setNear] = useState(true);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(0);
  const root = useRef<HTMLElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const story = useRef<Route>({ t: 0 });
  const motion = useRef<ReturnType<typeof follow> | null>(null);
  const [step, setStep] = useState(0);
  const [phone] = useState(() => matchMedia(PHONE).matches);

  // One thing at a time, each after the page has answered: scrolling, then 3D, then texture.
  useEffect(() => {
    if (!live) return;
    let on = true;
    const rest = async (next: number) => {
      await calm();
      if (on) setStep(next);
    };
    rest(1).then(() => rest(2));
    return () => {
      on = false;
    };
  }, [live]);
  useEffect(() => {
    if (!live || !step) return;
    let on = true;
    import("./motion").then(({ follow }) => {
      // Whoever left meanwhile took the page away before React says so.
      if (on && root.current && sky.current)
        motion.current = follow(root.current, sky.current, story.current, setNow, setNear);
    });
    return () => {
      on = false;
      motion.current?.stop();
      motion.current = null;
    };
  }, [live, lang, step > 0]);

  const jump = (i: number) => {
    const p = root.current!.querySelectorAll<HTMLElement>(".ub-chapter")[i];
    const y = i === 0 ? 0 : p.getBoundingClientRect().top + scrollY + (p.offsetHeight - innerHeight) / 2;
    if (motion.current) motion.current.to(y);
    else scrollTo({ top: y, behavior: "smooth" });
  };

  return (
    <section ref={root} className={`ub-story ${live ? "moving" : "still"}`}>
      {live && (
        <div className="ub-stage">
          <div ref={sky} className="ub-sky" style={{ backgroundColor: SKY[0] }} />
          {step > 1 && ready && (
            <Quiet>
              <Suspense fallback={null}>
                <Grain
                  className="ub-grain"
                  colorBack="#00000000"
                  colors={["#ffffff", "#ffffff66", "#00000055"]}
                  shape="corners"
                  softness={0.9}
                  intensity={0.35}
                  noise={0.55}
                  speed={near && !phone ? 0.6 : 0}
                  minPixelRatio={1}
                  maxPixelCount={phone ? 250_000 : 500_000}
                />
              </Suspense>
            </Quiet>
          )}
          <picture className={`ub-poster ${ready || now ? "gone" : ""}`}>
            <source media={PHONE} srcSet={file("art/poster-tall.webp")} />
            <img src={file("art/poster-wide.webp")} alt="" fetchPriority="high" />
          </picture>
          <div className={`ub-world ${ready ? "on" : ""}`}>
            {step > 0 && (
              <Quiet>
                <Suspense fallback={null}>
                  <World story={story} active={near} onReady={() => setReady(true)} />
                </Suspense>
              </Quiet>
            )}
          </div>
          <nav className={`ub-stops ${NIGHT.includes(now) ? "night" : ""}`}>
            {c.chapters.map(([h], i) => (
              <button
                key={h}
                aria-label={c.chapterN(i + 1)}
                aria-current={now === i ? "step" : undefined}
                onClick={() => jump(i)}
              >
                <i />
              </button>
            ))}
          </nav>
        </div>
      )}
      <div className="ub-chapters">
        {c.chapters.map(([h, p], i) => (
          <section
            key={i}
            className={`ub-chapter ${i % 2 ? "right" : ""} ${NIGHT.includes(i) ? "night" : ""}`}
            style={live ? undefined : { backgroundColor: SKY[i] }}
          >
            <div className="ub-words">
              {i ? <h2>{h}</h2> : <h1>{h}</h1>}
              {i === 0 && <strong>{c.runs}</strong>}
              <p>{p}</p>
              {i === 0 ? first : i === c.chapters.length - 1 ? end : null}
            </div>
            {!live && (
              <img
                src={file(`art/${PICTURES[i]}.webp`)}
                alt=""
                width="720"
                height="720"
                loading={i ? "lazy" : undefined}
                decoding="async"
              />
            )}
          </section>
        ))}
      </div>
      {live && (
        <button className={`ub-follow ${now ? "gone" : ""}`} tabIndex={now ? -1 : 0} onClick={() => jump(1)}>
          {c.follow}
          <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden>
            <path d="M10 3v13M4 10l6 6 6-6" />
          </svg>
        </button>
      )}
    </section>
  );
}
