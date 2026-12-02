// The Logs tab of the side panel: the logs of one Docker container. The docker mod shares the
// container list and which one was clicked; the tab bar shows the tab while a container runs.
// Shows the last lines, reads them again every couple of seconds and stays at the end unless
// you scroll up. In the docker mod's demo mode the lines are made up.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { exec, theme, settings, shared, setShared, layout, window, checking } from "herdr";

const TAIL = 400; // lines kept on screen
const POLL_MS = 2000;
const ANSI = /\x1b\[[0-9;?]*[ -\/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g;
const BAD = /\b(error|fatal|panic|exception|traceback)\b/i;
const WARN = /\bwarn(ing)?\b/i;

export const clean = (text) => text.replace(ANSI, "").split("\n")
  .map((line) => line.split("\r").pop().replaceAll("\t", "  ").trimEnd());

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// True while the side panel is open on this tab: nothing is read otherwise.
function showing() {
  const root = layout(), panel = find(root, "panel");
  if (!panel) return true; // some other layout: assume it is on screen
  return !panel.hidden && find(root, "panel-body")?.active === "logs";
}

function demoLines(name) {
  const now = Date.now();
  const stamp = (i) => new Date(now - (40 - i) * 1700).toISOString().slice(11, 19);
  const says = [
    "INFO  GET /api/health 200 3ms", "INFO  GET /api/orders?page=2 200 41ms", "INFO  POST /api/orders 201 88ms",
    "WARN  slow query (412ms): select * from orders where status = $1", "INFO  GET /api/users/me 200 7ms",
    "ERROR upstream timed out after 5000ms: payments", "INFO  retrying payments (1 of 3)", "INFO  POST /api/payments 200 640ms",
  ];
  return [`${stamp(0)} INFO  ${name} started, listening on :8080`, ...Array.from({ length: 40 }, (_, i) => `${stamp(i + 1)} ${says[i % says.length]}`)];
}

export default class DockerLogs extends View {
  init(_props, cx) {
    this.id = null; // the container whose lines are held
    this.lines = [];
    this.loaded = false;
    this.error = null;
    this.paused = false;
    this.copied = false;
    this.scroll = ScrollHandle.new();
    if (checking()) return;
    cx.timer.every(POLL_MS, (cx) => {
      if (this.paused || window()?.visible === false || !showing()) return;
      this.refresh(cx);
    });
  }

  // The clicked container, or the first running one.
  current() {
    const docker = shared("docker") ?? {};
    const all = docker.containers ?? [];
    return { all, demo: Boolean(docker.demo), c: all.find((c) => c.id === shared("docker.logs")) ?? all.find((c) => c.up) ?? null };
  }

  atEnd() {
    const offset = this.scroll.offset(), view = this.scroll.viewport_size(), content = this.scroll.content_size();
    return offset.y + view.height >= content.height - 1;
  }

  refresh(cx) {
    const { c, demo } = this.current();
    if (!c || this.loading) return;
    this.loading = true;
    cx.spawn(async (cx) => {
      const same = c.id === this.id;
      let lines = same ? this.lines : [], error = null;
      try {
        if (demo) lines = lines.length ? lines : demoLines(c.name);
        else {
          // Through sh so stdout and stderr come back in the order the container wrote them.
          const r = await exec("sh", ["-c", 'docker logs --tail "$1" "$2" 2>&1', "sh", String(TAIL), c.id], { timeout: 15000 });
          const out = clean(r.stdout || "");
          while (out.length && !out[out.length - 1]) out.pop();
          if (r.code !== 0) error = out.pop() || "docker logs failed";
          else lines = out;
        }
      } catch (e) {
        error = String(e?.message ?? e);
      }
      this.loading = false;
      if (this.current().c?.id !== c.id) return this.refresh(cx); // another container was picked meanwhile
      const changed = !same || !this.loaded || error !== this.error || lines.length !== this.lines.length
        || lines[lines.length - 1] !== this.lines[this.lines.length - 1] || lines[0] !== this.lines[0];
      if (!changed) return;
      const follow = !same || !this.loaded || this.atEnd();
      this.id = c.id;
      this.lines = lines;
      this.error = error;
      this.loaded = true;
      if (follow && lines.length) this.scroll.scroll_to_item(lines.length - 1);
      cx.notify();
    });
  }

  button(t, id, label, action) {
    return div().id(id).flex_none().px(8).py(3).rounded(6).border(1).border_color(t.border).text_size(12).text_color(t.muted)
      .cursor_pointer().hover((s) => s.bg(t.raised).text_color(t.foreground))
      .on_click((_e, cx) => action(cx))
      .child(label);
  }

  render(cx) {
    const t = theme();
    const { all, c } = this.current();
    const shell = v_flex().size_full().min_h(0).bg(t.surface).text_color(t.foreground).text_size(13);
    if (!c) return shell.child(div().p(14).text_color(t.dim).child("No containers."));
    const fresh = c.id === this.id;
    if (!fresh && !this.loading && !checking()) this.refresh(cx);
    // Running containers, plus the picked one when it is stopped.
    const choices = all.filter((x) => x.up || x.id === c.id);
    const empty = !fresh || !this.loaded ? "Loading…" : this.error ?? (this.lines.length ? null : "This container has not written any logs.");
    return shell
      .child(h_flex().id("dl-pick").flex_none().w_full().h(42).px(10).pt(10).pb(8).gap(5).items_center().overflow_x_scrollbar()
        .children(choices.map((x) => h_flex().id(`dl-c-${x.id}`).flex_none().h(24).px(8).gap(6).items_center().rounded(6).text_size(12)
          .bg(x.id === c.id ? t.selected : t.surface).text_color(x.id === c.id ? t.foreground : t.muted)
          .cursor_pointer().hover((s) => s.bg(t.hover))
          .on_click(() => setShared("docker.logs", x.id))
          .child(div().size(6).flex_none().rounded(3).bg(x.up ? t.done : t.idle ?? t.dim))
          .child(x.service || x.name))))
      .child(h_flex().flex_none().px(12).pb(8).gap(6).items_center().border_b(1).border_color(t.border)
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim)
          .child([c.name, c.status, this.paused ? "paused" : "live"].filter(Boolean).join(" · ")))
        .child(this.button(t, "dl-pause", this.paused ? "Resume" : "Pause", (cx) => {
          this.paused = !this.paused;
          if (!this.paused) this.refresh(cx);
          cx.notify();
        }))
        .child(this.button(t, "dl-end", "End", (cx) => {
          if (this.lines.length) this.scroll.scroll_to_item(this.lines.length - 1);
          cx.notify();
        }))
        .child(this.button(t, "dl-copy", this.copied ? "Copied ✓" : "Copy", (cx) => {
          cx.write_to_clipboard(this.lines.join("\n"));
          this.copied = true;
          cx.timer.after(1500, (cx) => { this.copied = false; cx.notify(); });
          cx.notify();
        })))
      .when(Boolean(empty), (el) => el.child(div().p(14).text_color(fresh && this.error ? t.blocked : t.dim).child(empty)))
      .when(!empty, (el) => el.child(
        v_flex().id("dl-lines").flex_1().min_h(0).px(12).py(10).bg(t.canvas)
          .font_family(settings().font_family ?? "JetBrains Mono").text_size(12)
          .overflow_y_scrollbar().track_scroll(this.scroll)
          .children(this.lines.map((line) => div().w_full().flex_none()
            .text_color(BAD.test(line) ? t.blocked : WARN.test(line) ? t.working : t.muted)
            .child(line || " ")))));
  }
}
