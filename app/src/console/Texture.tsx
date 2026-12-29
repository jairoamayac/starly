/**
 * A gradient in four flat colours, dotted like an old screen. Each treasury has its own, drawn
 * from its address, so two projects are never confused. It is painted once: nothing moves.
 */
import { useEffect, useRef } from "react";

const COLORS = [
  [15, 15, 15],
  [10, 58, 63],
  [0, 122, 133],
  [253, 218, 36],
];
/** The order in which the 16 dots of a tile light up. */
const TILE = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const DOT = 2;

function paint(canvas: HTMLCanvasElement, seed: string) {
  const w = Math.ceil(canvas.clientWidth / DOT),
    h = Math.ceil(canvas.clientHeight / DOT),
    pen = canvas.getContext("2d");
  if (!w || !h || !pen) return;
  canvas.width = w;
  canvas.height = h;
  const n = [...seed].reduce((a, s) => (Math.imul(a, 31) + s.charCodeAt(0)) >>> 0, 7),
    pick = (i: number) => ((n >>> (i * 7)) & 127) / 127;
  const image = pen.createImageData(w, h),
    from = w < 300 ? 0.55 : 0.3; // dark on the left, where the words are
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / 110,
        v = y / 110;
      const bend = Math.sin(v * (2 + pick(0)) + u * 1.3 + pick(1) * 6) * 1.4,
        wave = 0.5 + 0.5 * Math.sin(u * (1.4 + pick(2)) - v * 2.2 + bend + pick(3) * 6);
      const far = Math.min(1, Math.max(0, (x / w - from) / (0.9 - from))),
        at = wave * far * far * (3 - 2 * far) * (COLORS.length - 1),
        low = Math.min(COLORS.length - 2, Math.floor(at)),
        lit = at - low > (TILE[(y % 4) * 4 + (x % 4)] + 0.5) / 16 ? 1 : 0;
      image.data.set([...COLORS[low + lit], 255], (y * w + x) * 4);
    }
  pen.putImageData(image, 0, 0);
}
export function Texture({ seed }: { seed: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!,
      size = new ResizeObserver(() => paint(c, seed));
    size.observe(c);
    return () => size.disconnect();
  }, [seed]);
  return <canvas ref={ref} className="ub-texture" aria-hidden />;
}
