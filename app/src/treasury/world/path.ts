/** The story's route, shared by the page and the 3D scene. No 3D code here: it loads later. */
export type Story = { t: number };
/** Sky of each chapter; the page paints it behind the canvas and the scene fades into it. */
export const SKY = ["#b7ace8", "#1d2350", "#9fdbe0", "#ddd9ca", "#0f0f16"];
export const CHAPTERS = SKY.length;
/** Rests at each chapter, walks in between: chapter `i`, and how far along the way to the next. */
export function where(t: number) {
  const i = Math.min(CHAPTERS - 2, Math.max(0, Math.floor(t)));
  const x = Math.min(1, Math.max(0, (t - i - 0.18) / 0.64));
  return { i, f: x * x * (3 - 2 * x) };
}
