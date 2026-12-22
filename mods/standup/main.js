// Standup board: a Linear team's issues in four columns (Todo, In Progress,
// In Review, Done) with a speaker queue on top. Nala shuffles who talks first, each turn
// gets a two-minute timer, and the board narrows to the person speaking.
// Linear needs a personal API key in KEY_FILE (the same one the work mod reads).
// Keys while the board has the keyboard: n / → next, p / ← back, s shuffle, r reload, esc everyone.
import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, readTextFile, home, appHome, theme, window, settings, checking, nextCommand } from "herdr";

// Which team and who is in standup: {"team": "ENG", "people": ["ada", "grace"]} (team key and
// Linear display names). Without the file: your first Linear team, everyone in it.
const CONFIG_FILE = () => `${home()}/.config/herdr-work/standup.json`;
const WIDE_PX = 760; // below this (the side panel) the columns become tabs
const KEY_FILE = () => `${home()}/.config/herdr-work/linear-api-key`;
// Outside the mod folder, so downloading a picture does not reload the mod.
const AVATAR_DIR = "data/standup-avatars";
const REFRESH_MS = 120000;
const TURN_SECONDS = 120;
const STALE_DAYS = 5;
const CAT = "mods/cat/cat-face.svg";

const ISSUE_FIELDS = `identifier title url priority updatedAt completedAt
  state { name type } assignee { id } labels(first: 3) { nodes { name color } }`;
const TEAMS_QUERY = `{ viewer { teams(first: 1) { nodes { key } } } }`;
const QUERY = `query($team: String!, $since: DateTimeOrDuration!) { team(id: $team) { name key
  members(first: 50) { nodes { id name displayName avatarUrl active } }
  open: issues(first: 250, filter: { state: { type: { in: ["unstarted", "started"] } } }) { nodes { ${ISSUE_FIELDS} } }
  done: issues(first: 150, filter: { completedAt: { gte: $since } }) { nodes { ${ISSUE_FIELDS} } } } }`;

const COLUMNS = [
  { id: "todo", title: "Todo", emoji: "📋", tone: (t) => t.ansi4, empty: "Nothing lined up" },
  { id: "progress", title: "In Progress", emoji: "🔨", tone: (t) => t.ansi3, empty: "Hands free!" },
  { id: "review", title: "In Review", emoji: "👀", tone: (t) => t.ansi5, empty: "No PRs waiting" },
  { id: "done", title: "Done", emoji: "🚀", tone: (t) => t.ansi2, empty: "Ship something today 🚢" },
];

const SINCE = [
  { id: "standup", label: "Since last standup" },
  { id: "week", label: "This week" },
];

const WRAPS = [
  "That's a wrap! Go build things 🛠️",
  "Standup complete. Nala approves 🐾",
  "Done! Shortest meeting of the day 🏁",
  "All voices heard. Back to shipping 🚢",
];

const DAY_MS = 86400000;
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Midnight of the previous working day: on Monday that is Friday.
function lastStandup(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  do d.setDate(d.getDate() - 1); while (d.getDay() === 0 || d.getDay() === 6);
  return d.toISOString();
}

function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < DAY_MS / 1000) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function columnOf(issue) {
  if (issue.state.type === "completed") return "done";
  if (issue.state.type === "unstarted") return "todo";
  if (/review/i.test(issue.state.name)) return "review";
  return "progress"; // In Progress, Blocked and any other started state
}

// Urgent first, no priority last, then the most recently touched.
const byPriority = (a, b) => ((a.priority || 9) - (b.priority || 9)) || (b.updatedAt > a.updatedAt ? 1 : -1);

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const initials = (name) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

async function linear(query, variables) {
  const key = (await readTextFile(KEY_FILE()))?.trim();
  if (!key) throw new Error(`No Linear API key in ${KEY_FILE()}`);
  const r = await fetch("https://api.linear.app/graphql", {
    method: "POST",
    headers: { Authorization: key, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const data = await r.json();
  if (data?.errors?.length) throw new Error(data.errors[0].message);
  if (!r.ok) throw new Error(`Linear answered ${r.status}`);
  return data.data;
}

export default class Standup extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.since = "standup";
    this.members = []; // [{ id, name, displayName, avatar }]
    this.issues = []; // with .column
    this.teamName = "";
    this.teamKey = "";
    this.loading = false;
    this.error = null;
    this.updated = null;
    this.avatars = new Set(); // member ids whose picture is on disk
    this.order = []; // member ids, in speaking order
    this.turn = -1; // index into order of who is talking; -1 shows everyone
    this.spoke = new Set();
    this.turnStart = 0;
    this.wrapped = null; // the closing line once everyone spoke
    this.shuffled = false;
    this.width = 0; // the board's width, from on_size_change
    this.tab = "progress"; // the column shown when narrow
    this.grouped = true; // swimlanes by assignee, as Jira's "Group by: Assignee"
    this.collapsed = new Set(); // lanes folded by hand
    this.peek = new Set(); // lanes opened by hand while someone else is speaking
    if (checking()) return;
    cx.timer.every(REFRESH_MS, (cx) => { if (window()?.visible !== false) this.refresh(cx); });
    // The turn clock: only ticks while someone is speaking.
    cx.timer.every(1000, (cx) => { if (this.turn >= 0 && window()?.visible !== false) cx.notify(); });
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "focus") this.handle.focus();
        cx.notify();
      }
    });
    this.refresh(cx);
  }

  refresh(cx) {
    if (this.loading) return;
    this.loading = true;
    cx.spawn(async (cx) => {
      try {
        const since = this.since === "week" ? new Date(Date.now() - 7 * DAY_MS).toISOString() : lastStandup();
        let config = {};
        try { config = JSON.parse((await readTextFile(CONFIG_FILE())) ?? "{}") ?? {}; } catch { config = {}; }
        const key = config.team || (await linear(TEAMS_QUERY)).viewer.teams.nodes[0]?.key;
        if (!key) throw new Error("You are in no Linear team");
        const people = Array.isArray(config.people) && config.people.length ? config.people : null;
        const { team } = await linear(QUERY, { team: key, since });
        this.teamName = team.name;
        this.teamKey = team.key;
        this.members = team.members.nodes.filter((m) => m.active && (!people || people.includes(m.displayName)))
          .map((m) => ({ id: m.id, name: m.name, displayName: m.displayName, avatarUrl: m.avatarUrl }))
          .sort((a, b) => a.name.localeCompare(b.name));
        const ids = this.members.map((m) => m.id);
        // Keep a shuffled order across reloads; add newcomers at the end.
        this.order = [...this.order.filter((id) => ids.includes(id)), ...ids.filter((id) => !this.order.includes(id))];
        this.issues = [...team.open.nodes, ...team.done.nodes]
          .filter((i) => ids.includes(i.assignee?.id))
          .map((i) => ({ ...i, column: columnOf(i) }));
        this.error = null;
        this.updated = new Date();
        this.fetchAvatars(cx);
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
    cx.notify();
  }

  // Slack pictures are downloaded once into the mod's hidden folder.
  fetchAvatars(cx) {
    cx.spawn(async (cx) => {
      await exec("mkdir", ["-p", `${appHome()}/${AVATAR_DIR}`]);
      for (const m of this.members) {
        if (this.avatars.has(m.id) || !m.avatarUrl) continue;
        const file = `${appHome()}/${AVATAR_DIR}/${m.id}.png`;
        const have = await exec("test", ["-s", file]);
        if (have.code !== 0) {
          const r = await exec("curl", ["-sfL", "--max-time", "15", "-o", file, m.avatarUrl]);
          if (r.code !== 0) continue;
        }
        this.avatars.add(m.id);
      }
      cx.notify();
    });
  }

  member(id) { return this.members.find((m) => m.id === id); }
  speaker() { return this.turn >= 0 ? this.member(this.order[this.turn]) : null; }

  setTurn(index) {
    this.turn = index;
    this.peek = new Set();
    this.turnStart = Date.now();
    this.wrapped = null;
  }

  next() {
    if (this.turn < 0 && !this.wrapped) {
      const first = this.order.findIndex((id) => !this.spoke.has(id));
      if (first >= 0) this.setTurn(first);
      return;
    }
    if (this.turn >= 0) this.spoke.add(this.order[this.turn]);
    const rest = this.order.map((id, i) => [id, i]).filter(([id]) => !this.spoke.has(id));
    const after = rest.find(([, i]) => i > this.turn) ?? rest[0];
    if (after) this.setTurn(after[1]);
    else {
      this.turn = -1;
      this.wrapped = WRAPS[Math.floor(Math.random() * WRAPS.length)];
    }
  }

  back() {
    if (this.turn <= 0) return;
    this.spoke.delete(this.order[this.turn - 1]);
    this.setTurn(this.turn - 1);
  }

  shuffle() {
    this.order = shuffle(this.order);
    this.spoke = new Set();
    this.turn = -1;
    this.wrapped = null;
    this.shuffled = true;
  }

  restart() {
    this.spoke = new Set();
    this.turn = -1;
    this.wrapped = null;
  }

  // ── pieces ──────────────────────────────────────────────────────────

  avatar(member, size) {
    const t = theme();
    const root = div().w(size).h(size).flex_none().rounded_full().overflow_hidden().bg(t.raised);
    if (member && this.avatars.has(member.id)) return root.child(image(`${AVATAR_DIR}/${member.id}.png`).size_full().rounded_full());
    return root.flex().items_center().justify_center().text_color(t.foreground)
      .text_size(Math.round(size * 0.4)).font_semibold().child(member ? initials(member.name) : "?");
  }

  button(id, label, onClick, { primary = false, tone = null } = {}) {
    const t = theme();
    const bg = primary ? (tone ?? t.accent) : t.surface;
    return h_flex().id(id).h(28).px(12).gap(6).items_center().rounded(8).cursor_pointer()
      .bg(bg).border_1().border_color(primary ? bg : t.border)
      .text_size(12.5).font_medium().text_color(primary ? t.background : t.foreground)
      .hover((s) => s.opacity(0.85))
      .on_click((_e, cx) => { onClick(cx); this.handle.focus(); cx.notify(); })
      .child(label);
  }

  // ── Jira-style board (full width) ───────────────────────────────────

  issueType(issue) {
    const t = theme();
    const names = issue.labels.nodes.map((l) => l.name.toLowerCase());
    if (names.includes("bug")) return { glyph: "●", color: t.ansi1 };
    if (names.includes("feature")) return { glyph: "★", color: t.ansi2 };
    if (names.includes("improvement")) return { glyph: "↑", color: t.ansi4 };
    return { glyph: "✓", color: t.ansi6 };
  }

  priorityIcon(issue) {
    const t = theme();
    const p = { 1: ["⇈", t.ansi1], 2: ["↑", t.ansi1], 3: ["=", t.ansi3], 4: ["↓", t.ansi4] }[issue.priority];
    return div().w(14).flex_none().text_size(13).font_bold().text_color(p ? p[1] : t.border).child(p ? p[0] : "·");
  }

  lozenge(text, color) {
    return div().px(5).py(0.5).rounded(3).text_size(10).font_bold().text_color(color).bg(`${color}24`).child(text.toUpperCase());
  }

  card(issue, col) {
    const t = theme();
    const who = this.member(issue.assignee?.id);
    const type = this.issueType(issue);
    const done = col.id === "done";
    const stale = !done && col.id !== "todo" && Date.now() - new Date(issue.updatedAt).getTime() > STALE_DAYS * DAY_MS;
    const blocked = /block/i.test(issue.state.name);
    const labels = issue.labels.nodes.filter((l) => !["bug", "feature", "improvement"].includes(l.name.toLowerCase())).slice(0, 2);
    return v_flex().id(`card-${issue.identifier}`).flex_none().p(10).gap(8).rounded(6)
      .bg(t.background).border_1().border_color(blocked ? t.ansi1 : t.border).shadow_xs()
      .cursor_pointer().hover((s) => s.bg(t.hover).border_color(t.input))
      .on_click(() => { exec("open", [issue.url]); })
      .child(div().text_size(13).text_color(done ? t.muted : t.foreground).whitespace_normal().child(issue.title))
      .when(blocked || stale || labels.length > 0, (el) => el.child(h_flex().gap(4).flex_wrap()
        .when(blocked, (e) => e.child(this.lozenge("🚧 Blocked", t.ansi1)))
        .when(stale, (e) => e.child(this.lozenge(`🐢 quiet ${ago(issue.updatedAt)}`, t.ansi3)))
        .children(labels.map((l) => this.lozenge(l.name, t.muted)))))
      .child(h_flex().gap(6).items_center()
        .child(h_flex().w(16).h(16).flex_none().rounded(3).bg(type.color).items_center().justify_center()
          .text_size(10).font_bold().text_color(t.background).child(type.glyph))
        .child(div().text_size(11.5).font_medium().text_color(t.muted).when(done, (e) => e.line_through()).child(issue.identifier))
        .child(div().flex_1())
        .when(done, (e) => e.child(div().text_size(11).text_color(t.ansi2).child(`${ago(issue.completedAt)} ago`)))
        .child(this.priorityIcon(issue))
        .child(this.avatar(who, 22)));
  }

  jiraTop() {
    const t = theme();
    const now = new Date();
    return v_flex().flex_none().gap(4)
      .child(div().text_size(12).text_color(t.dim).child(`Projects  /  ${this.teamName}  /  ${this.teamKey} board`))
      .child(h_flex().gap(10).items_center()
        .child(div().text_size(22).font_bold().text_color(t.foreground).child("Daily Standup"))
        .child(div().text_size(20).child("☕"))
        .child(div().text_size(12.5).text_color(t.muted).pt(4).child(`${DAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`))
        .child(div().flex_1())
        .child(h_flex().p(2).gap(2).rounded(7).bg(t.surface).border_1().border_color(t.border).children(SINCE.map((s) =>
          h_flex().id(`since-${s.id}`).h(24).px(10).items_center().rounded(5).cursor_pointer().text_size(12)
            .bg(this.since === s.id ? t.selected : t.surface).text_color(this.since === s.id ? t.foreground : t.muted)
            .hover((st) => st.text_color(t.foreground))
            .on_click((_e, cx) => { if (this.since !== s.id) { this.since = s.id; this.refresh(cx); } this.handle.focus(); })
            .child(`Done: ${s.label.toLowerCase()}`))))
        .child(h_flex().id("reload").h(28).px(10).gap(6).items_center().rounded(6).cursor_pointer()
          .text_size(12).text_color(t.dim).hover((s) => s.text_color(t.foreground).bg(t.hover))
          .on_click((_e, cx) => { this.refresh(cx); this.handle.focus(); })
          .child(this.loading ? div().w(12).frames(["◐", "◓", "◑", "◒"], 120).child("◐") : div().child("↻"))
          .child(this.updated ? `${this.updated.getHours()}:${String(this.updated.getMinutes()).padStart(2, "0")}` : "loading")));
  }

  // Jira's filter row: the people (overlapping avatars), Group by, a nudge, then the meeting controls.
  toolbar() {
    const t = theme();
    const current = this.speaker();
    const left = this.order.filter((id) => !this.spoke.has(id)).length;
    const faces = h_flex().items_center().pl(4).children(this.order.map((id, index) => {
      const talking = index === this.turn, done = this.spoke.has(id);
      return div().id(`face-${id}`).relative().ml(-4).cursor_pointer().rounded_full().border_2()
        .border_color(talking ? t.accent : t.background)
        .when(done && !talking, (el) => el.opacity(0.4))
        .hover((s) => s.border_color(t.input))
        .on_click((_e, cx) => { if (talking) this.turn = -1; else this.setTurn(index); this.handle.focus(); cx.notify(); })
        .child(this.avatar(this.member(id), 32))
        .when(talking, (el) => el.child(div().absolute().inset_0().rounded_full().border_2().border_color(t.accent)
          .loop("opacity", { from: 0.2, to: 1, period: 1100 })));
    }));
    const quick = (id, label, on, onClick) => h_flex().id(id).h(28).px(10).items_center().rounded(6).cursor_pointer()
      .text_size(12.5).font_medium().bg(on ? `${t.accent}26` : t.surface).text_color(on ? t.accent : t.foreground)
      .border_1().border_color(on ? t.accent : t.border).hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { onClick(); this.handle.focus(); cx.notify(); }).child(label);

    let line, sub;
    if (this.wrapped) { line = this.wrapped; sub = `${this.issues.filter((i) => i.column === "done").length} shipped`; }
    else if (current) {
      const nextId = this.order.find((id, i) => i > this.turn && !this.spoke.has(id)) ?? this.order.find((id, i) => i !== this.turn && !this.spoke.has(id));
      line = `🎤 ${current.name}`;
      sub = nextId ? `On deck: ${this.member(nextId).name}` : "Last one, bring it home 🏁";
    } else if (this.shuffled) { line = `Nala picked ${this.member(this.order.find((id) => !this.spoke.has(id)))?.name ?? "someone"} first`; sub = "Hit Start when everyone's here"; }
    else { line = "Ready when you are"; sub = "Shuffle for a random order"; }
    const elapsed = current ? (Date.now() - this.turnStart) / 1000 : 0;
    const over = elapsed > TURN_SECONDS;
    const pct = Math.min(100, (elapsed / TURN_SECONDS) * 100);
    const barTone = over ? t.ansi1 : pct > 75 ? t.ansi3 : t.ansi2;

    const review = this.issues.filter((i) => i.column === "review").length;
    const progress = this.issues.filter((i) => i.column === "progress").length;
    const blocked = this.issues.filter((i) => /block/i.test(i.state.name)).length;
    const nudge = blocked ? `🚧 ${blocked} blocked` : review > Math.max(4, progress * 2) ? "👀 Review pile is growing" : null;

    return h_flex().flex_none().gap(10).items_center()
      .child(faces)
      .child(quick("all", "Everyone", this.turn < 0, () => { this.turn = -1; }))
      .child(quick("group", this.grouped ? "Group: Assignee" : "Group: None", this.grouped, () => { this.grouped = !this.grouped; }))
      .when(Boolean(nudge), (el) => el.child(div().px(8).py(4).rounded(6).bg(t.raised).text_size(12).text_color(t.foreground).child(nudge)))
      .child(div().flex_1())
      .child(h_flex().gap(10).items_center().pl(6).pr(6).py(4).rounded(10).bg(t.surface).border_1().border_color(t.border)
        .child(div().relative().w(30).h(30).flex_none()
          .child(image(CAT).absolute().left(0).w(30).h(30)
            .loop("top", current ? { from: 2, to: -3, period: 480 } : { from: 1, to: -1, period: 2400 })))
        .child(v_flex().w(240).gap(2)
          .child(div().text_size(13).font_semibold().text_color(t.foreground).truncate().child(line))
          .child(current
            ? h_flex().gap(8).items_center()
              .child(div().flex_1().h(5).rounded(3).bg(t.raised).overflow_hidden().child(div().h_full().w(`${pct}%`).rounded(3).bg(barTone)))
              .child(div().text_size(11).font_semibold().text_color(over ? t.ansi1 : t.muted).child(over ? `⏰ ${clock(elapsed)}` : clock(elapsed)))
            : div().text_size(11).text_color(t.muted).truncate().child(sub)))
        .when(this.turn > 0, (el) => el.child(this.button("back", "◀", () => this.back())))
        .child(this.button("shuffle", "🎲", () => this.shuffle()))
        .child(this.wrapped
          ? this.button("again", "↺ Again", () => this.restart(), { primary: true })
          : this.button("next", current ? (left <= 1 ? "Finish 🏁" : "Next ▶") : "▶ Start", () => this.next(), { primary: true })));
  }

  sortCards(issues, col) {
    return col.id === "done"
      ? [...issues].sort((a, b) => (b.completedAt > a.completedAt ? 1 : -1))
      : [...issues].sort(byPriority);
  }

  // One swimlane: a person (or everyone) across the four columns.
  lane(id, member, issues) {
    const t = theme();
    const current = this.speaker();
    const talking = current && member && current.id === member.id;
    const folded = member && (current ? !talking && !this.peek.has(id) : this.collapsed.has(id));
    const cells = h_flex().gap(8).items_stretch().children(COLUMNS.map((col) => {
      const cards = this.sortCards(issues.filter((i) => i.column === col.id), col);
      return v_flex().flex_1().min_w(0).min_h(56).p(6).gap(6).rounded(6).bg(t.surface)
        .children(cards.map((i) => this.card(i, col)));
    }));
    if (!member) return cells;
    const n = (c) => issues.filter((i) => i.column === c).length;
    return v_flex().flex_none().gap(6)
      .child(h_flex().id(`lane-${id}`).h(34).px(4).gap(8).items_center().rounded(6).cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => {
          const set = current ? this.peek : this.collapsed;
          if (set.has(id)) set.delete(id); else set.add(id);
          this.handle.focus(); cx.notify();
        })
        .child(div().w(12).text_size(11).text_color(t.dim).child(folded ? "▸" : "▾"))
        .child(this.avatar(member, 24))
        .child(div().text_size(13.5).font_semibold().text_color(t.foreground).child(member.name))
        .child(div().text_size(12).text_color(t.dim).child(`${issues.length} issues`))
        .when(Boolean(talking), (el) => el.child(div().loop("opacity", { from: 0.55, to: 1, period: 1100 }).child(this.lozenge("🎤 speaking", t.accent))))
        .when(this.spoke.has(id) && !talking, (el) => el.child(this.lozenge("✓ done", t.ansi2)))
        .when(Boolean(folded), (el) => el.child(div().text_size(11.5).text_color(t.dim)
          .child(`🔨 ${n("progress")}   👀 ${n("review")}   🚀 ${n("done")}`))))
      .when(!folded, (el) => el.child(cells));
  }

  board() {
    const t = theme();
    const current = this.speaker();
    const all = this.grouped || !current ? this.issues : this.issues.filter((i) => i.assignee?.id === current.id);
    const heads = h_flex().flex_none().gap(8).children(COLUMNS.map((col) => {
      const n = all.filter((i) => i.column === col.id).length;
      return h_flex().flex_1().min_w(0).h(38).px(12).gap(8).items_center().rounded(6).bg(t.surface)
        .child(div().w(8).h(8).rounded_full().bg(col.tone(t)))
        .child(div().text_size(11.5).font_semibold().text_color(t.muted).child(col.title.toUpperCase()))
        .child(div().text_size(11.5).text_color(t.dim).child(String(n)))
        .child(div().flex_1())
        .when(col.id === "done", (el) => el.child(div().text_size(12).text_color(t.ansi2).child("✓")));
    }));
    const lanes = this.grouped
      ? this.order.map((id) => this.lane(id, this.member(id), all.filter((i) => i.assignee?.id === id)))
      : [this.lane("all", null, all)];
    return v_flex().flex_1().min_h(0).gap(8)
      .child(heads)
      .child(div().flex_1().min_h(0).relative()
        .child(v_flex().id("lanes").absolute().inset_0().overflow_y_scroll().gap(10).pb(8).children(lanes)));
  }

  // ── narrow (side panel) ─────────────────────────────────────────────

  narrowHeader() {
    const t = theme();
    const now = new Date();
    return v_flex().flex_none().gap(8)
      .child(h_flex().gap(6).items_center()
        .child(div().text_size(15).font_bold().text_color(t.foreground).child("Standup ☕"))
        .child(div().text_size(11.5).text_color(t.dim).child(`${DAYS[now.getDay()].slice(0, 3)}, ${MONTHS[now.getMonth()]} ${now.getDate()}`))
        .child(div().flex_1())
        .child(h_flex().id("reload").h(24).px(6).gap(4).items_center().rounded(6).cursor_pointer()
          .text_size(11.5).text_color(t.dim).hover((s) => s.text_color(t.foreground).bg(t.hover))
          .on_click((_e, cx) => { this.refresh(cx); this.handle.focus(); })
          .child(this.loading ? div().w(12).frames(["◐", "◓", "◑", "◒"], 120).child("◐") : div().child("↻"))
          .child(this.updated ? `${this.updated.getHours()}:${String(this.updated.getMinutes()).padStart(2, "0")}` : "")));
  }

  narrowStage() {
    const t = theme();
    const current = this.speaker();
    const left = this.order.filter((id) => !this.spoke.has(id)).length;
    let line;
    if (this.wrapped) line = this.wrapped;
    else if (current) line = `${current.displayName[0].toUpperCase()}${current.displayName.slice(1)}, you're up!`;
    else if (this.shuffled) line = `Nala picked ${this.member(this.order.find((id) => !this.spoke.has(id)))?.displayName ?? "someone"} first 🐾`;
    else line = "Ready when you are";
    const elapsed = current ? (Date.now() - this.turnStart) / 1000 : 0;
    const over = elapsed > TURN_SECONDS;
    const pct = Math.min(100, (elapsed / TURN_SECONDS) * 100);
    const barTone = over ? t.ansi1 : pct > 75 ? t.ansi3 : t.ansi2;
    const avatars = this.order.map((id, index) => {
      const m = this.member(id);
      const talking = index === this.turn, done = this.spoke.has(id);
      return v_flex().id(`chip-${id}`).w(56).flex_none().items_center().gap(3).cursor_pointer()
        .when(done && !talking, (el) => el.opacity(0.4))
        .on_click((_e, cx) => { this.setTurn(index); this.handle.focus(); cx.notify(); })
        .child(div().relative()
          .child(this.avatar(m, 36))
          .when(talking, (el) => el.child(div().absolute().inset_0().rounded_full().border_2().border_color(t.accent)
            .loop("opacity", { from: 0.25, to: 1, period: 1100 })))
          .when(done && !talking, (el) => el.child(h_flex().absolute().right(-3).bottom(-3).w(15).h(15).rounded_full()
            .bg(t.ansi2).items_center().justify_center().text_size(9.5).font_bold().text_color(t.background).child("✓"))))
        .child(div().text_size(11).text_color(talking ? t.foreground : t.muted).child(m.displayName));
    });
    const everyone = v_flex().id("chip-all").w(56).flex_none().items_center().gap(3).cursor_pointer()
      .on_click((_e, cx) => { this.turn = -1; this.handle.focus(); cx.notify(); })
      .child(h_flex().w(36).h(36).rounded_full().items_center().justify_center().text_size(17)
        .bg(this.turn < 0 ? t.selected : t.raised).border_2().border_color(this.turn < 0 ? t.accent : t.raised).child("👥"))
      .child(div().text_size(11).text_color(this.turn < 0 ? t.foreground : t.muted).child("All"));
    return v_flex().flex_none().gap(10).p(10).rounded(12).bg(t.surface).border_1().border_color(t.border)
      .child(h_flex().gap(8).items_center()
        .child(div().relative().w(30).h(30).flex_none()
          .child(image(CAT).absolute().left(0).w(30).h(30)
            .loop("top", current ? { from: 2, to: -3, period: 480 } : { from: 1, to: -1, period: 2400 })))
        .child(div().flex_1().min_w(0).text_size(13.5).font_semibold().text_color(t.foreground).truncate().child(line)))
      .when(Boolean(current), (el) => el.child(h_flex().gap(8).items_center()
        .child(div().flex_1().h(5).rounded(3).bg(t.raised).overflow_hidden()
          .child(div().h_full().w(`${pct}%`).rounded(3).bg(barTone)))
        .child(div().text_size(11.5).font_semibold().text_color(over ? t.ansi1 : t.muted)
          .child(over ? `⏰ ${clock(elapsed)}` : `${clock(elapsed)} / ${clock(TURN_SECONDS)}`))))
      .child(h_flex().justify_between().child(everyone).children(avatars))
      .child(h_flex().gap(6)
        .when(this.turn > 0, (el) => el.child(this.button("back", "◀", () => this.back())))
        .child(this.button("shuffle", "🎲 Shuffle", () => this.shuffle()))
        .child(div().flex_1())
        .child(this.wrapped
          ? this.button("again", "↺ Again", () => this.restart(), { primary: true })
          : this.button("next", current ? (left <= 1 ? "Finish 🏁" : "Next ▶") : "▶ Start", () => this.next(), { primary: true })));
  }

  // The four columns as tabs, then the chosen one's cards.
  narrowBoard(shown) {
    const t = theme();
    const col = COLUMNS.find((c) => c.id === this.tab);
    const tabs = h_flex().flex_none().p(2).gap(2).rounded(9).bg(t.surface).border_1().border_color(t.border).children(COLUMNS.map((c) => {
      const on = c.id === this.tab, tone = c.tone(t), n = shown.filter((i) => i.column === c.id).length;
      return v_flex().id(`tab-${c.id}`).flex_1().min_w(0).py(4).items_center().gap(1).rounded(7).cursor_pointer()
        .bg(on ? t.selected : t.surface).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { this.tab = c.id; this.handle.focus(); cx.notify(); })
        .child(div().text_size(12).font_bold().text_color(on ? tone : t.muted).child(`${c.emoji} ${n}`))
        .child(div().text_size(10.5).text_color(on ? t.foreground : t.dim).truncate().child(c.title))
        .child(div().w(18).h(2).rounded(1).bg(on ? tone : t.surface));
    }));
    const issues = shown.filter((i) => i.column === col.id);
    const sorted = col.id === "done"
      ? [...issues].sort((a, b) => (b.completedAt > a.completedAt ? 1 : -1))
      : [...issues].sort(byPriority);
    return v_flex().flex_1().min_h(0).gap(8)
      .child(tabs)
      .child(div().flex_1().min_h(0).relative()
        .child(v_flex().id(`col-${col.id}`).absolute().inset_0().overflow_y_scroll().gap(8).pb(4)
          .children(sorted.length
            ? sorted.map((i) => this.card(i, col))
            : [v_flex().pt(30).items_center().gap(6).text_color(t.dim).text_size(12.5)
                .child(div().text_size(22).child(col.id === "done" ? "🌱" : "🫧"))
                .child(col.empty)])))
      .child(h_flex().flex_none().gap(2).p(2).rounded(8).bg(t.surface).border_1().border_color(t.border).children(SINCE.map((s) =>
        h_flex().id(`since-${s.id}`).flex_1().h(22).justify_center().items_center().rounded(6).cursor_pointer().text_size(11)
          .bg(this.since === s.id ? t.selected : t.surface).text_color(this.since === s.id ? t.foreground : t.muted)
          .on_click((_e, cx) => { if (this.since !== s.id) { this.since = s.id; this.refresh(cx); } this.handle.focus(); })
          .child(`🚀 ${s.label}`))));
  }

  render(_cx) {
    const t = theme();
    const current = this.speaker();
    const shown = current ? this.issues.filter((i) => i.assignee?.id === current.id) : this.issues;
    const wide = this.width >= WIDE_PX;
    const error = this.error && div().p(10).rounded(8).bg(`${t.ansi1}22`).text_color(t.ansi1).text_size(12.5).whitespace_normal()
      .child(`Couldn't reach Linear: ${this.error}`);
    return v_flex().id("standup").size_full().min_h(0).p(wide ? 20 : 10).gap(wide ? 14 : 10).bg(t.background)
      .text_color(t.foreground).rounded(10)
      .on_size_change((size, cx) => {
        const w = size.width / (Number(settings().zoom) || 1);
        if ((w >= WIDE_PX) !== (this.width >= WIDE_PX) || !this.width) { this.width = w; cx.notify(); } else this.width = w;
      })
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        const k = e.key;
        if (k === "n" || k === "right" || k === "space") this.next();
        else if (k === "p" || k === "left") this.back();
        else if (k === "s") this.shuffle();
        else if (k === "r") this.refresh(cx);
        else if (k === "escape") this.turn = -1;
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .on_mouse_down("left", () => this.handle.focus())
      .when(wide, (el) => el
        .child(this.jiraTop())
        .child(this.toolbar())
        .when(Boolean(error), (el) => el.child(error))
        .child(this.board()))
      .when(!wide, (el) => el
        .child(this.narrowHeader())
        .child(this.narrowStage())
        .when(Boolean(error), (el) => el.child(error))
        .child(this.narrowBoard(shown)));
  }
}
