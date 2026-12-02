// Docker containers in the sidebar, under Agents: every container on this machine (running or
// not), with a button to stop a running one or start a stopped one. Clicking a container opens
// its logs in the side panel's Logs tab (the docker-logs mod reads what is shared here). A file named DEMO in this
// folder swaps Docker for made-up containers that only change in memory.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, readTextFile, appHome, theme, layout, window, checking, run, shared, setShared } from "herdr";

// The "working" mark: my calico's face jumping in place (the picture lives in the cat mod).
const jumpingCat = (size, color) => div().relative().size(size).flex_none()
  .child(image("mods/cat/cat-face.svg").absolute().left(0).w(size).h(size).loop("top", { from: 2, to: -3, period: 520 }));

const POLL_MS = 5000;
const FORMAT = ["ID", "Names", "State", "Status", 'Label "com.docker.compose.project"', 'Label "com.docker.compose.service"', "Ports"]
  .map((field) => `{{.${field}}}`).join("\t");
const DEMO_FILE = () => `${appHome()}/mods/docker/DEMO`;
const DEMO = [
  ["a1", "orbit-api-1", "running", "Up 3 hours", "orbit", "api", "0.0.0.0:8080->8080/tcp"],
  ["a2", "orbit-web-1", "running", "Up 3 hours", "orbit", "web", "0.0.0.0:3000->3000/tcp"],
  ["a3", "orbit-postgres-1", "running", "Up 2 days (healthy)", "orbit", "postgres", "0.0.0.0:5432->5432/tcp"],
  ["a4", "orbit-redis-1", "running", "Up 2 days", "orbit", "redis", "0.0.0.0:6379->6379/tcp"],
  ["a5", "orbit-worker-1", "exited", "Exited (0) 5 hours ago", "orbit", "worker", ""],
  ["a6", "orbit-mailhog-1", "exited", "Exited (137) 2 days ago", "orbit", "mailhog", ""],
].map((row) => row.join("\t")).join("\n");
// States a container can be stopped from; anything else (exited, created, dead) can be started.
const UP = new Set(["running", "restarting", "paused"]);

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Same test as the agents mod: the sidebar is a rail when it is this narrow.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// "0.0.0.0:3001->3001/tcp, [::]:3001->3001/tcp" -> ":3001"
function hostPorts(ports) {
  const found = [...ports.matchAll(/:(\d+)->/g)].map((m) => m[1]);
  return [...new Set(found)].map((port) => `:${port}`).join(" ");
}

export function parse(stdout) {
  return stdout.split("\n").filter(Boolean).map((line) => {
    const [id, name, state, status, project, service, ports = ""] = line.split("\t");
    return { id, name, state, status, project, service, ports: hostPorts(ports), up: UP.has(state) };
  }).sort((a, b) => a.project.localeCompare(b.project) || a.name.localeCompare(b.name));
}

async function list() {
  const r = await exec("docker", ["ps", "-a", "--format", FORMAT], { timeout: 10000 });
  if (r.code !== 0) {
    const text = (r.stderr || r.stdout || "").trim();
    if (/not found|ENOENT/i.test(text)) throw new Error("Docker is not installed.");
    if (/daemon|docker\.sock/i.test(text)) throw new Error("Docker is not running.");
    throw new Error(text.split("\n").pop() || "docker ps failed");
  }
  return parse(r.stdout);
}

export default class Docker extends View {
  init(_props, cx) {
    this.containers = [];
    this.loaded = false;
    this.error = null;
    this.busy = new Map(); // container id -> "start" | "stop" while the command runs
    this.failed = new Map(); // container id -> why its last start/stop failed
    this.folded = false;
    if (checking()) return;
    cx.timer.every(POLL_MS, (cx) => {
      if (window()?.visible === false) return;
      this.refresh(cx);
    });
    cx.spawn(async (cx) => {
      if ((await readTextFile(DEMO_FILE())) !== null) this.demo = parse(DEMO);
      this.refresh(cx);
    });
  }

  refresh(cx) {
    if (this.loading) return;
    this.loading = true;
    cx.spawn(async (cx) => {
      try { this.containers = this.demo ?? await list(); this.error = null; }
      catch (e) { this.error = String(e?.message ?? e); this.containers = []; }
      this.loading = false;
      this.loaded = true;
      this.share();
      cx.notify();
    });
  }

  toggle(c, cx) {
    if (this.busy.has(c.id)) return;
    const action = c.up ? "stop" : "start";
    this.busy.set(c.id, action);
    this.failed.delete(c.id);
    cx.spawn(async (cx) => {
      try {
        if (this.demo) {
          this.demo = this.demo.map((d) => (d.id === c.id ? { ...d, up: !c.up, state: c.up ? "exited" : "running", status: c.up ? "Exited (0) just now" : "Up 1 second" } : d));
          return;
        }
        const r = await exec("docker", [action, c.id], { timeout: 60000 });
        if (r.code !== 0) this.failed.set(c.id, (r.stderr || r.stdout || "").trim().split("\n").pop() || `docker ${action} failed`);
      } catch (e) {
        this.failed.set(c.id, String(e?.message ?? e));
      } finally {
        this.busy.delete(c.id);
        this.loading = false; // a poll in flight may predate the change: read again
        this.refresh(cx);
        cx.notify();
      }
    });
    cx.notify();
  }

  // The Logs tab and the tab bar read the list from here.
  share() {
    const next = { demo: Boolean(this.demo), containers: this.containers.map(({ id, name, service, status, up }) => ({ id, name, service, status, up })) };
    if (JSON.stringify(next) !== JSON.stringify(shared("docker") ?? null)) setShared("docker", next);
  }

  logs(c) {
    setShared("docker.logs", c.id);
    run("layout.select", { stack: "panel-body", child: "logs" });
    run("layout.show", { id: "panel" });
  }

  dot(t, c) {
    if (this.busy.has(c.id) || c.state === "restarting") return jumpingCat(16, t.working);
    if (c.status.includes("(unhealthy)")) return div().size(7).mx(2).flex_none().rounded(4).bg(t.blocked);
    if (c.state === "paused") return div().size(7).mx(2).flex_none().rounded(4).bg(t.working);
    if (c.up) return div().size(7).mx(2).flex_none().rounded(4).bg(t.done);
    return div().size(7).mx(2).flex_none().rounded(4).border(1.5).border_color(t.idle ?? t.dim);
  }

  row(t, c, showProject) {
    const working = this.busy.get(c.id);
    const failed = this.failed.get(c.id);
    const label = c.service || c.name;
    const button = div()
      .id(`dk-btn-${c.id}`)
      .flex_none()
      .p(4)
      .rounded(5)
      .text_color(working ? t.dim : c.up ? t.blocked : t.done)
      .when(!working, (el) => el.cursor_pointer().hover((s) => s.bg(t.raised)))
      .tooltip(working ? (working === "stop" ? "Stopping…" : "Starting…") : c.up ? `Stop ${c.name}` : `Start ${c.name}`)
      .on_click((_e, cx) => {
        cx.stop_propagation();
        this.toggle(c, cx);
      })
      .child(svg(`mods/docker/${c.up ? "stop" : "play"}.svg`).size(12));
    return h_flex()
      .id(`dk-${c.id}`)
      .px(8)
      .h(30)
      .flex_none()
      .rounded(8)
      .items_center()
      .gap(9)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .tooltip(failed ?? `${c.name} · ${c.status} · click for logs`)
      .on_click(() => this.logs(c))
      .child(h_flex().w(14).flex_none().items_center().justify_center().child(this.dot(t, c)))
      .child(h_flex().flex_1().min_w(0).gap(5).items_center()
        .child(div().min_w(0).truncate().text_color(c.up ? t.foreground : t.muted).child(label))
        .when(showProject && Boolean(c.project), (el) => el.child(div().flex_none().text_color(t.dim).child(`· ${c.project}`))))
      .when(Boolean(failed), (el) => el.child(div().flex_none().text_size(11).text_color(t.blocked).child("failed")))
      .when(!failed && Boolean(c.ports) && c.up, (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(c.ports)))
      .child(button);
  }

  render() {
    const t = theme();
    const collapsed = narrow();
    const all = this.containers;
    const running = all.filter((c) => c.up).length;
    const shell = v_flex().size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border).text_size(13);
    if (collapsed) {
      return shell.child(v_flex().id("dk-rail").flex_1().min_h(0).pt(8).gap(9).items_center().overflow_y_scrollbar()
        .children(all.map((c) => this.dot(t, c))));
    }
    const projects = new Set(all.map((c) => c.project));
    const empty = this.error ?? (!this.loaded ? "Loading…" : all.length ? null : "No containers.");
    return shell
      .child(h_flex()
        .id("dk-head")
        .px(16)
        .h(41)
        .pt(14)
        .pb(5)
        .gap(6)
        .flex_none()
        .items_center()
        .text_size(11.5)
        .font_medium()
        .text_color(t.dim)
        .cursor_pointer()
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => { this.folded = !this.folded; cx.notify(); })
        .child("Docker")
        .when(all.length > 0, (el) => el.child(div().font_normal().child(`${running} of ${all.length} running`)))
        .child(div().flex_1())
        .when(this.folded, (el) => el.child(svg("mods/workspace-chrome/chevron-right.svg").size(11).flex_none())))
      .when(!this.folded && Boolean(empty), (el) => el.child(div().px(16).text_size(12).text_color(t.dim).child(empty)))
      .when(!this.folded && !empty, (el) => el.child(
        v_flex().id("dk-list").flex_1().min_h(0).px(8).overflow_y_scrollbar().mode("always")
          .children(all.map((c) => this.row(t, c, projects.size > 1)))));
  }
}
