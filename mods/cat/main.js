// Nala, a calico cat, sits on top of the window and sways her tail. No card behind her: she
// is a frameless overlay window, so she can be dragged anywhere and stays where dropped.
// With ALWAYS she is there all the time. Without it she comes only after IDLE_S seconds
// without a key, click or scroll (anywhere on the Mac, not only in Herdr) and leaves at the
// next input.
// One copy floats in the layout, draws nothing and decides when she shows. The other mods'
// "working" mark, cat-face.svg, lives here too.

import { View, div, image } from "gpui-kit";
import { exec, props, settings, window, checking, openOverlay, closeOverlay } from "herdr";

const ALWAYS = true;
const IDLE_S = 300; // seconds without input before she comes to sit
const TICK_MS = 2000, IDLE_EVERY = 10; // input is read every 20 s, every 2 s while she is out
const W = 112, H = 96; // her box
// Seconds since the last keyboard, mouse or trackpad input, from macOS.
const IDLE_COMMAND = "ioreg -c IOHIDSystem | awk '/HIDIdleTime/ {print int($NF/1000000000); exit}'";
const OUTLINE = "#8a7f78", BLACK = "#17120f", ORANGE = "#d88a3c";
// The tail, base to tip, as a string of overlapping 9px beads: [x, y, color, how far it sways].
// Beads sit 2px apart along a curve so the outline reads as one smooth shape; the sway grows
// with the square of the way up, so the tip swings and the base stays put.
const TAIL_PATH = [[70, 81], [77, 79], [81, 73], [83, 65], [82, 57], [79, 50], [76, 45]];
const TAIL = [];
for (let i = 0; i < TAIL_PATH.length - 1; i += 1) {
  const [x0, y0] = TAIL_PATH[i], [x1, y1] = TAIL_PATH[i + 1];
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2);
  for (let k = 0; k < steps; k += 1) {
    const at = (i + k / steps) / (TAIL_PATH.length - 1); // 0 at the base, 1 at the tip
    TAIL.push([x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps, at > 0.3 && at < 0.58 ? ORANGE : BLACK, Math.round(14 * at * at)]);
  }
}

export default class Cat extends View {
  init(_props, cx) {
    this.role = props()?.role ?? "watch"; // "watch" (the floating copy), "probe" or "cat"
    if (this.role !== "watch" || checking()) return;
    this.shown = null; // the overlay she is in, while she shows
    if (ALWAYS) { this.show(); return; }
    let tick = 0, reading = false;
    cx.timer.every(TICK_MS, (cx) => {
      tick += 1;
      if (reading || window()?.visible === false || !(this.shown || tick % IDLE_EVERY === 0)) return;
      reading = true;
      cx.spawn(async () => {
        let idle = 0;
        try { idle = Number((await exec("sh", ["-c", IDLE_COMMAND], { timeout: 5000 })).stdout) || 0; } catch { /* not macOS: never idle */ }
        reading = false;
        if (idle >= IDLE_S && !this.shown) this.show();
        if (idle < IDLE_S && this.shown) { closeOverlay(this.shown); this.shown = null; }
      });
    });
  }

  // A mod cannot ask how big the window is, so a see-through overlay the size of the window
  // measures it, then puts her in the bottom right corner (or where she was last dropped).
  show() {
    this.shown = openOverlay({ mod: "cat", kind: "window", frame: "none", width: 1, height: 1, props: { role: "probe" } });
  }

  render() {
    if (this.role === "watch") return div();
    if (this.role === "probe") {
      return div().size_full().on_size_change((size) => {
        if (this.measured) return;
        this.measured = true;
        const zoom = settings()?.zoom || 1;
        closeOverlay(props().overlay);
        openOverlay({ mod: "cat", kind: "window", frame: "none", key: "nala", width: W, height: H, props: { role: "cat" },
          at: { x: Math.round(size.width / zoom) - W - 14, y: Math.round(size.height / zoom) - H - 34 } });
      });
    }
    // Each tail bead sways a little further than the one below it, so the tail bends. Native
    // loops, no timers. The outline beads go first so the colored ones merge into one shape.
    const bead = ([x, y, , sway], d, color, off) => div().absolute().top(y - off).size(d).rounded(d / 2).bg(color)
      .left(x - off).when(sway > 0, (el) => el.loop("left", { from: x - off - sway / 2, to: x - off + sway, period: 1800 }));
    return div().relative().w(W).h(H)
      .children(TAIL.map((t) => bead(t, 12, OUTLINE, 1.5)))
      .children(TAIL.map((t) => bead(t, 9, t[2], 0)))
      .child(image("mods/cat/nala-body.svg").absolute().left(0).top(0).w(96).h(96))
      .child(image("mods/cat/cat-face.svg").absolute().left(24).top(5).w(48).h(48));
  }
}
