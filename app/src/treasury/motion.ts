/**
 * Turns scrolling into `story.t`, which the 3D scene follows, and moves the words. It loads
 * after the first paint: until then the page simply scrolls.
 */
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { SKY, where, type Story } from "./world/path";

gsap.registerPlugin(ScrollTrigger);

export function follow(
  el: HTMLElement,
  sky: HTMLElement,
  story: Story,
  onChapter: (i: number) => void,
  onNear: (near: boolean) => void,
) {
  let on = true; // undoing the animations also runs their updates
  const smooth = new Lenis({ lerp: 0.11 });
  const tick = (s: number) => smooth.raf(s * 1000);
  smooth.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(tick);
  const ctx = gsap.context(() => {
    const parts = [...el.querySelectorAll<HTMLElement>(".ub-chapter")];
    const colors = SKY.slice(1).map((to, i) => gsap.utils.interpolate(SKY[i], to));
    let middle: number[] = [],
      painted = "";
    const measure = () => {
      middle = parts.map((p) => p.getBoundingClientRect().top + scrollY + p.offsetHeight / 2);
    };
    const paint = () => {
      if (!on) return;
      const { i, f } = where(story.t),
        color = colors[i](f);
      if (color !== painted) sky.style.backgroundColor = painted = color;
      onChapter(Math.round(story.t));
    };
    // The scene trails the finger a little, which is what makes the walk feel soft.
    const go = gsap.quickTo(story, "t", { duration: 0.55, ease: "power3", onUpdate: paint });
    const update = () => {
      const y = scrollY + innerHeight / 2;
      let k = middle.findIndex((m) => m > y);
      k = k === -1 ? parts.length - 1 : Math.max(1, k);
      go(gsap.utils.clamp(0, parts.length - 1, k - 1 + (y - middle[k - 1]) / (middle[k] - middle[k - 1])));
    };
    measure();
    paint();
    ScrollTrigger.create({
      trigger: el,
      start: "top bottom",
      end: "bottom top",
      onUpdate: update,
      onRefresh: () => {
        measure();
        update();
      },
      onToggle: (s) => onNear(s.isActive),
    });
    // The words hold still while the scene plays. On a tall screen they wait to be above Starly before they show.
    const phone = innerWidth < 820 || innerWidth < innerHeight,
      [from, to, leave, gone] = phone ? [28, 6, 84, 62] : [30, 4, 96, 72];
    parts.forEach((p, i) => {
      const words = p.querySelectorAll(".ub-words > *");
      if (i)
        gsap.from(words, {
          y: phone ? 24 : 70,
          opacity: 0,
          stagger: 0.12,
          ease: "power2.out",
          scrollTrigger: { trigger: p, start: `top ${from}%`, end: `top ${to}%`, scrub: 0.4 },
        });
      if (i < parts.length - 1)
        gsap.fromTo(
          p.querySelector(".ub-words"),
          { y: 0, opacity: 1 },
          {
            y: -60,
            opacity: 0,
            immediateRender: false,
            ease: "power1.in",
            scrollTrigger: { trigger: p, start: `bottom ${leave}%`, end: `bottom ${gone}%`, scrub: 0.4 },
          },
        );
    });
  }, el);
  return {
    to: (y: number) => smooth.scrollTo(y, { duration: 1.6 }),
    stop: () => {
      on = false;
      ctx.revert();
      gsap.ticker.remove(tick);
      smooth.destroy();
    },
  };
}
