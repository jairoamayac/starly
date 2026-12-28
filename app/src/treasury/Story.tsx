/**
 * The welcome story. The page scrolls normally; this only turns the scroll position into
 * `story.t`, which the 3D scene follows. Without 3D (or with reduced motion) each chapter
 * shows its own picture instead, and nothing is lost.
 */
import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { COPY, type Lang } from "./copy";
import { SKY, where, type Story as Route } from "./world/path";

const World = lazy(() => import("./world/World"));
const Grain = lazy(() => import("@paper-design/shaders-react").then((m) => ({ default: m.GrainGradient })));
const PICTURES = ["beat", "sleep", "work", "stop", "send"];
const NIGHT = [1, 4]; // chapters with a dark sky
gsap.registerPlugin(ScrollTrigger);

/** If the graphics card gives up, the words stay and the page keeps working. */
class Quiet extends Component<{ children: ReactNode }, { off: boolean }> {
  state = { off: false };
  static getDerivedStateFromError() { return { off: true }; }
  render() { return this.state.off ? null : this.props.children; }
}

function can3D() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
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
  const lenis = useRef<Lenis | null>(null);

  useEffect(() => {
    if (!live) return;
    const el = root.current!, skyEl = sky.current!;
    let on = true; // undoing the animations also runs their updates
    const smooth = (lenis.current = new Lenis({ lerp: 0.11 }));
    const tick = (s: number) => smooth.raf(s * 1000);
    smooth.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    const ctx = gsap.context(() => {
      const parts = [...el.querySelectorAll<HTMLElement>(".ub-chapter")];
      let middle: number[] = [];
      const measure = () => { middle = parts.map((p) => p.getBoundingClientRect().top + scrollY + p.offsetHeight / 2); };
      const paint = () => {
        if (!on) return;
        const { i, f } = where(story.current.t);
        skyEl.style.backgroundColor = gsap.utils.interpolate(SKY[i], SKY[i + 1], f);
        setNow(Math.round(story.current.t));
      };
      // The scene trails the finger a little, which is what makes the walk feel soft.
      const go = gsap.quickTo(story.current, "t", { duration: 0.55, ease: "power3", onUpdate: paint });
      const update = () => {
        const y = scrollY + innerHeight / 2;
        let k = middle.findIndex((m) => m > y);
        k = k === -1 ? parts.length - 1 : Math.max(1, k);
        go(gsap.utils.clamp(0, parts.length - 1, k - 1 + (y - middle[k - 1]) / (middle[k] - middle[k - 1])));
      };
      measure(); paint();
      ScrollTrigger.create({ trigger: el, start: "top bottom", end: "bottom top", onUpdate: update, onRefresh: () => { measure(); update(); }, onToggle: (s) => setNear(s.isActive) });
      parts.forEach((p, i) => {
        const words = p.querySelectorAll(".ub-words > *");
        if (i) gsap.from(words, { y: 70, opacity: 0, stagger: 0.12, ease: "power2.out", scrollTrigger: { trigger: p, start: "top 55%", end: "top 5%", scrub: 0.4 } });
        if (i < parts.length - 1) gsap.fromTo(p.querySelector(".ub-words"), { y: 0, opacity: 1 }, { y: -60, opacity: 0, immediateRender: false, ease: "power1.in", scrollTrigger: { trigger: p, start: "bottom 78%", end: "bottom 38%", scrub: 0.4 } });
      });
    }, el);
    return () => { on = false; ctx.revert(); gsap.ticker.remove(tick); smooth.destroy(); lenis.current = null; };
  }, [live, lang]);

  const jump = (i: number) => {
    const p = root.current!.querySelectorAll<HTMLElement>(".ub-chapter")[i];
    lenis.current?.scrollTo(i === 0 ? 0 : p.getBoundingClientRect().top + scrollY + (p.offsetHeight - innerHeight) / 2, { duration: 1.6 });
  };

  return (
    <section ref={root} className={`ub-story ${live ? "moving" : "still"}`}>
      {live && (
        <div className="ub-stage">
          <div ref={sky} className="ub-sky" style={{ backgroundColor: SKY[0] }} />
          <Quiet><Suspense fallback={null}>
            <Grain className="ub-grain" colorBack="#00000000" colors={["#ffffff", "#ffffff66", "#00000055"]} shape="corners" softness={0.9} intensity={0.35} noise={0.55} speed={near ? 0.6 : 0} minPixelRatio={1} maxPixelCount={700_000} />
          </Suspense></Quiet>
          <div className={`ub-world ${ready ? "on" : ""}`}><Quiet><Suspense fallback={null}><World story={story} active={near} onReady={() => setReady(true)} /></Suspense></Quiet></div>
          <nav className={`ub-stops ${NIGHT.includes(now) ? "night" : ""}`}>
            {c.chapters.map(([h], i) => <button key={h} aria-label={c.chapterN(i + 1)} aria-current={now === i ? "step" : undefined} onClick={() => jump(i)}><i /></button>)}
          </nav>
        </div>
      )}
      <div className="ub-chapters">
        {c.chapters.map(([h, p], i) => (
          <section key={i} className={`ub-chapter ${i % 2 ? "right" : ""} ${NIGHT.includes(i) ? "night" : ""}`} style={live ? undefined : { backgroundColor: SKY[i] }}>
            <div className="ub-words">
              {i ? <h2>{h}</h2> : <h1>{h}</h1>}
              <p>{p}</p>
              {i === 0 ? first : i === c.chapters.length - 1 ? end : null}
            </div>
            {!live && <img src={`/art/${PICTURES[i]}.webp`} alt="" width="720" height="720" loading={i ? "lazy" : undefined} />}
          </section>
        ))}
      </div>
      {live && <button className={`ub-follow ${now ? "gone" : ""}`} tabIndex={now ? -1 : 0} onClick={() => jump(1)}>{c.follow}<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden><path d="M10 3v13M4 10l6 6 6-6" /></svg></button>}
    </section>
  );
}
