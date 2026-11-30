// Work panel: my open PRs, PRs waiting for my review, and my open Linear issues.
// Clicking a row shows its description, status and comments inside the panel.
// A PR also has a Guide tab (reading order and nits, written by Claude through guide.sh),
// a Files changed tab, and a box to comment; PRs waiting for my review can also be
// approved or sent back with Request changes, and open PRs can be merged or queued.
// A file named DEMO in this folder swaps every source for the made-up data in demo.js.
// PRs come from the `gh` CLI. Linear needs a personal API key in LINEAR_KEY_FILE.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, Scrollbar, TextView, TextareaState, Textarea } from "gpui-base";
import { exec, readTextFile, home, appHome, theme, settings, window, checking } from "herdr";
import { ago, checksSummary, parseDiff } from "./util.js";
import { createDemo } from "./demo.js";

const REFRESH_MS = 300000;
const MAX_COMMENTS = 15;
const MAX_DIFF_ROWS = 600; // per file; the rest is left to the browser
const GUIDE_OPEN_ROWS = 200; // in the Guide, longer diffs start collapsed
const LINEAR_KEY_FILE = () => `${home()}/.config/herdr-work/linear-api-key`;
// Its presence turns demo mode on. It may hold JSON naming the view to start on,
// e.g. {"open": "review:0", "tab": "guide"} (section id : row, then overview | guide | files;
// with "files", "expand": true opens every diff).
const DEMO_FILE = () => `${appHome()}/mods/work/DEMO`;
const PR_LIST_FIELDS = "repository,number,title,updatedAt,url,isDraft";
const GUIDE_SCRIPT = () => `${appHome()}/mods/work/guide.sh`;
const PR_DETAIL_FIELDS = "title,body,state,isDraft,author,headRefName,baseRefName,headRefOid,additions,deletions,mergeStateStatus,autoMergeRequest,"
  + "changedFiles,reviewDecision,statusCheckRollup,comments,reviews";
const LINEAR_LIST_QUERY = `{ viewer { assignedIssues(first: 50, orderBy: updatedAt,
  filter: { state: { type: { nin: ["completed", "canceled", "duplicate"] } } }) {
  nodes { identifier title url priorityLabel updatedAt state { name } } } } }`;
const MERGE_QUERY = `query($owner: String!, $name: String!, $number: Int!, $branch: String!) {
  repository(owner: $owner, name: $name) { viewerDefaultMergeMethod mergeQueue(branch: $branch) { id }
    pullRequest(number: $number) { isInMergeQueue } } }`;
const LINEAR_ISSUE_QUERY = `query($id: String!) { issue(id: $id) {
  title description priorityLabel state { name } assignee { name } project { name }
  labels { nodes { name } }
  comments(first: 50) { nodes { body createdAt user { name } } } } }`;

async function run(command, args, options) {
  const r = await exec(command, args, options);
  if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim() || `${command} failed`);
  return r.stdout;
}

const gh = async (args) => JSON.parse(await run("gh", args));

async function linear(query, variables) {
  const key = (await readTextFile(LINEAR_KEY_FILE()))?.trim();
  if (!key) throw new Error(`No Linear API key in ${LINEAR_KEY_FILE()}`);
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

async function searchPrs(filter, reviewable = false) {
  const prs = await gh(["search", "prs", filter, "--state=open", "--limit", "30", "--json", PR_LIST_FIELDS]);
  return prs.map((pr) => ({
    kind: "pr", reviewable, key: pr.url, url: pr.url, tag: `#${pr.number}`, title: pr.title,
    note: pr.isDraft ? "draft" : pr.repository?.name ?? "", when: ago(pr.updatedAt),
  }));
}

async function linearIssues() {
  const data = await linear(LINEAR_LIST_QUERY);
  return data.viewer.assignedIssues.nodes.map((issue) => ({
    kind: "issue", key: issue.identifier, url: issue.url, tag: issue.identifier, title: issue.title,
    note: issue.state?.name ?? "", when: ago(issue.updatedAt),
  }));
}

// { headSha, summary, sections: [{ title, why, look_for, files }], nits: [{ path, line, comment }] }
async function prGuide(item) {
  return JSON.parse(await run(GUIDE_SCRIPT(), [item.url], { timeout: 300000 }));
}

// How this PR can be merged: { open, queue, inQueue, auto, method, ready }, or null if unknown.
async function mergeInfo(item, pr) {
  const [, owner, name, number] = /github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/.exec(item.url) ?? [];
  if (!owner) return null;
  try {
    const { repository } = (await gh(["api", "graphql", "-f", `query=${MERGE_QUERY}`, "-f", `owner=${owner}`,
      "-f", `name=${name}`, "-F", `number=${number}`, "-f", `branch=${pr.baseRefName}`])).data;
    return {
      open: pr.state === "OPEN" && !pr.isDraft,
      queue: Boolean(repository.mergeQueue),
      inQueue: Boolean(repository.pullRequest?.isInMergeQueue),
      auto: Boolean(pr.autoMergeRequest),
      method: repository.viewerDefaultMergeMethod.toLowerCase(), // merge | squash | rebase
      ready: ["CLEAN", "UNSTABLE", "HAS_HOOKS"].includes(pr.mergeStateStatus),
    };
  } catch { return null; }
}

function cachedGuide(item) {
  try { return JSON.parse(localStorage.getItem(`guide:${item.url}`) ?? "null"); } catch { return null; }
}

// Both loaders return { title, facts: string[], body, comments: [{ author, at, body }] };
// a PR also has headSha and merge (see mergeInfo).
async function prDetail(item) {
  const pr = await gh(["pr", "view", item.url, "--json", PR_DETAIL_FIELDS]);
  const review = { APPROVED: "Approved", CHANGES_REQUESTED: "Changes requested", REVIEW_REQUIRED: "Review required" };
  const comments = [...(pr.comments ?? []), ...(pr.reviews ?? []).filter((r) => r.body?.trim())]
    .map((c) => ({ author: c.author?.login ?? "?", at: c.createdAt ?? c.submittedAt, body: c.body }))
    .sort((a, b) => new Date(a.at) - new Date(b.at));
  const merge = await mergeInfo(item, pr);
  return {
    title: pr.title,
    headSha: pr.headRefOid,
    merge,
    facts: [
      pr.isDraft ? "Draft" : pr.state[0] + pr.state.slice(1).toLowerCase(),
      merge?.inQueue ? "In merge queue" : merge?.auto ? "Auto-merge on" : null,
      review[pr.reviewDecision],
      checksSummary(pr.statusCheckRollup),
      `+${pr.additions} −${pr.deletions} in ${pr.changedFiles} files`,
      `${pr.headRefName} → ${pr.baseRefName}`,
      `by ${pr.author?.login ?? "?"}`,
    ].filter(Boolean),
    body: pr.body,
    comments,
  };
}

async function issueDetail(item) {
  const { issue } = await linear(LINEAR_ISSUE_QUERY, { id: item.key });
  return {
    title: issue.title,
    facts: [
      issue.state?.name,
      issue.priorityLabel,
      issue.project?.name,
      ...(issue.labels?.nodes ?? []).map((label) => label.name),
      issue.assignee?.name && `assigned to ${issue.assignee.name}`,
    ].filter(Boolean),
    body: issue.description,
    comments: (issue.comments?.nodes ?? [])
      .map((c) => ({ author: c.user?.name ?? "?", at: c.createdAt, body: c.body }))
      .sort((a, b) => new Date(a.at) - new Date(b.at)),
  };
}

// Everything the panel reads or does goes through an api object. `live` talks to GitHub,
// Linear and Claude; createDemo() in demo.js has the same shape with made-up data.
const live = {
  demo: false,
  searchPrs, linearIssues, prDetail, issueDetail, prGuide,
  prDiff: (item) => run("gh", ["pr", "diff", item.url], { timeout: 60000 }),
  // kind: "approve", "comment" or "changes"
  review(item, kind, body) {
    if (kind === "approve") return run("gh", ["pr", "review", item.url, "--approve"]);
    if (kind === "changes") return run("gh", ["pr", "review", item.url, "--request-changes", "--body", body]);
    return run("gh", item.reviewable ? ["pr", "review", item.url, "--comment", "--body", body] : ["pr", "comment", item.url, "--body", body]);
  },
  // On a branch with a merge queue gh picks the strategy and queues the PR itself.
  merge(item, merge) {
    const how = merge.queue ? [] : [`--${merge.method}`, ...(merge.ready ? [] : ["--auto"])];
    return run("gh", ["pr", "merge", item.url, ...how]);
  },
  openUrl(url) { exec("open", [url]); },
};

// The code font may fuse runs like === or => into one ligature glyph, which then overlaps the
// text after it. A zero-width non-joiner between operator characters keeps them apart.
const unfuse = (text) => text.replace(/([=!<>|&:+*\/.~#^?-])(?=[=!<>|&:+*\/.~#^?-])/g, "$1\u200C");

export default class Work extends View {
  init(_props, cx) {
    this.sections = [
      { id: "mine", title: "My open PRs", load: () => this.api.searchPrs("--author=@me") },
      { id: "review", title: "Waiting for my review", load: () => this.api.searchPrs("--review-requested=@me", true) },
      { id: "linear", title: "My Linear issues", load: () => this.api.linearIssues() },
    ].map((section) => ({ ...section, rows: [], error: null, loaded: false }));
    this.loading = false;
    this.updated = null;
    this.open = null; // { item, detail, error } while a PR or issue is shown
    this.review = TextareaState.new({ placeholder: "Leave a comment…", rows: 3 });
    this.review.on("change", (_e, cx) => cx.notify());
    this.api = live;
    this.startView = null; // demo only: the view to open after the first load
    if (checking()) return;
    cx.timer.every(REFRESH_MS, (cx) => {
      if (window()?.visible === false) return;
      this.refresh(cx);
      this.refreshOpen(cx);
    });
    cx.spawn(async (cx) => {
      const flag = await readTextFile(DEMO_FILE());
      if (flag !== null) {
        this.api = createDemo();
        try { this.startView = JSON.parse(flag); } catch { this.startView = null; }
      }
      this.refresh(cx);
    });
  }

  refresh(cx) {
    if (this.loading) return;
    this.loading = true;
    cx.spawn(async (cx) => {
      await Promise.all(this.sections.map(async (section) => {
        try { section.rows = await section.load(); section.error = null; }
        catch (e) { section.error = String(e?.message ?? e); }
        section.loaded = true;
      }));
      this.loading = false;
      this.updated = new Date();
      this.openStartView(cx);
      cx.notify();
    });
    cx.notify();
  }

  openStartView(cx) {
    const start = this.startView;
    this.startView = null;
    if (!start?.open) return;
    const [section, index] = String(start.open).split(":");
    const item = this.sections.find((s) => s.id === section)?.rows[Number(index) || 0];
    if (!item) return;
    this.show(item, cx);
    if (start.tab === "guide") this.showGuide(cx);
    else if (start.tab === "files") {
      this.showFiles(cx);
      if (start.expand) this.expandOnLoad = true; // open every file once the diff arrives
    }
  }

  loadDetail(item) { return item.kind === "pr" ? this.api.prDetail(item) : this.api.issueDetail(item); }

  // Reloads the PR or issue being shown, keeping the tab, expanded files and comment draft.
  // The guide is not rewritten: it costs a Claude run, and it flags itself when the PR moved on.
  refreshOpen(cx) {
    const open = this.open;
    if (!open || !open.detail || open.send === "busy" || Object.values(open.actions).includes("busy")) return;
    cx.spawn(async (cx) => {
      try {
        const detail = await this.loadDetail(open.item);
        const files = open.files && detail.headSha !== open.detail.headSha ? parseDiff(await this.api.prDiff(open.item)) : open.files;
        open.detail = detail; open.files = files; open.error = null;
      } catch { /* keep what is shown; the next tick tries again */ }
      if (this.open === open) cx.notify();
    });
  }

  show(item, cx) {
    // actions.approve / actions.merge: null, "confirm", "busy", "done", or an error message.
    // send: null, "confirm" (request changes armed), "busy", "sent:<what>", or an error message.
    const open = {
      item, detail: null, error: null, tab: "overview", files: null, filesError: null, expanded: new Set(),
      actions: { approve: null, merge: null }, mergePlan: null,
      guide: item.kind === "pr" && !this.api.demo ? cachedGuide(item) : null, guideError: null, guideLoading: false, send: null,
      guideToggled: new Set(),
    };
    this.review.set_value("");
    this.open = open;
    cx.spawn(async (cx) => {
      try { open.detail = await this.loadDetail(item); }
      catch (e) { open.error = String(e?.message ?? e); }
      if (this.open === open) cx.notify();
    });
    cx.notify();
  }

  showFiles(cx) {
    this.open.tab = "files";
    this.loadFiles(cx);
    cx.notify();
  }

  loadFiles(cx) {
    const open = this.open;
    if (!open.files && !open.loadingFiles) {
      open.loadingFiles = true;
      cx.spawn(async (cx) => {
        try {
          open.files = parseDiff(await this.api.prDiff(open.item)); open.filesError = null;
          if (this.expandOnLoad) { open.expanded = new Set(open.files.map((file) => file.path)); this.expandOnLoad = false; }
        }
        catch (e) { open.filesError = String(e?.message ?? e); }
        open.loadingFiles = false;
        if (this.open === open) cx.notify();
      });
    }
  }

  showGuide(cx, regenerate = false) {
    const open = this.open;
    open.tab = "guide";
    this.loadFiles(cx);
    if ((!open.guide || regenerate) && !open.guideLoading) {
      open.guideLoading = true; open.guideError = null;
      cx.spawn(async (cx) => {
        try {
          open.guide = await this.api.prGuide(open.item);
          if (!this.api.demo) localStorage.setItem(`guide:${open.item.url}`, JSON.stringify(open.guide));
        } catch (e) { open.guideError = String(e?.message ?? e); }
        open.guideLoading = false;
        if (this.open === open) cx.notify();
      });
    }
    cx.notify();
  }

  // Shows one file's diff in the Files changed tab.
  jumpToFile(path, cx) {
    this.open.expanded.add(path);
    this.showFiles(cx);
  }

  // kind: "comment" or "changes". Request changes takes two clicks.
  send(kind, cx) {
    const open = this.open, body = this.review.value().trim();
    if (!body || open.send === "busy") return;
    if (kind === "changes" && open.send !== "confirm") { open.send = "confirm"; cx.notify(); return; }
    open.send = "busy";
    cx.spawn(async (cx) => {
      try {
        await this.api.review(open.item, kind, body);
        open.send = kind === "changes" ? "sent:Changes requested" : "sent:Comment posted";
        if (this.open === open) this.review.set_value("");
        try { open.detail = await this.api.prDetail(open.item); } catch { /* keep the previous detail */ }
      } catch (e) { open.send = String(e?.message ?? e); }
      if (this.open === open) cx.notify();
    });
    cx.notify();
  }

  reviewBox(t) {
    const open = this.open, state = open.send, ready = Boolean(this.review.value().trim()) && state !== "busy";
    const sent = state?.startsWith("sent:") ? state.slice(5) : null;
    const failed = state && !sent && !["confirm", "busy"].includes(state) ? state : null;
    const action = (id, label, solid, onClick) => div().id(id).h(28).px(12).flex().flex_none().items_center().rounded(7).text_size(12)
      .bg(ready && solid ? t.solid : t.raised).text_color(!ready ? t.dim : solid ? t.solid_foreground : t.foreground)
      .when(ready, (el) => el.cursor_pointer().on_click(onClick)).child(label);
    return v_flex().flex_none().p(10).gap(8).border_t(1).border_color(t.border)
      .child(div().id("work-review-box").w_full().h(76).p(8).rounded(8).border_1().border_color(t.border).text_size(12)
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).child(Textarea.new(this.review)))
      .when(Boolean(failed), (el) => el.child(div().text_size(11).text_color(t.ansi1).child(`Not sent: ${failed}`)))
      .child(h_flex().gap(8).items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(sent ? t.ansi2 : t.dim)
          .child(sent ? `${sent} ✓` : state === "busy" ? "Sending…" : state === "confirm" ? "Send this as Request changes?" : ""))
        .children(state === "confirm" ? [
          action("work-send-cancel", "Cancel", false, (_e, cx) => { open.send = null; cx.notify(); }),
          action("work-send-changes-confirm", "Confirm request changes", true, (_e, cx) => this.send("changes", cx)),
        ] : [
          ...(open.item.reviewable ? [action("work-send-changes", "Request changes", false, (_e, cx) => this.send("changes", cx))] : []),
          action("work-send-comment", "Comment", true, (_e, cx) => this.send("comment", cx)),
        ]));
  }

  guideBody(t) {
    const open = this.open, guide = open.guide, key = open.item.key;
    const prose = (id, text) => TextView.markdown(`work-guide-${key}-${id}`, text).selectable(true);
    const regenerate = this.button("work-guide-regenerate", "Regenerate", t, (_e, cx) => this.showGuide(cx, true));
    if (open.guideLoading) return [div().flex_none().text_color(t.dim).child("Claude is reading the diff… this takes 10 to 60 seconds")];
    if (open.guideError) return [div().flex_none().text_color(t.ansi1).child(open.guideError), h_flex().flex_none().child(regenerate)];
    if (!guide) return [div().flex_none().text_color(t.dim).child("No guide yet")];
    const stale = open.detail?.headSha && guide.headSha && open.detail.headSha !== guide.headSha;
    const fileChip = (path, id) => div().id(id).px(6).py(2).rounded(5).border_1().border_color(t.border).text_size(11)
      .text_color(t.accent).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.jumpToFile(path, cx)).child(path.split("/").pop());
    const heading = (text) => div().flex_none().pt(4).text_size(11).font_semibold().text_color(t.muted).child(text);
    return [
      h_flex().flex_none().items_center().gap(8)
        .child(div().flex_1().min_w(0).text_size(11).text_color(stale ? t.blocked : t.dim)
          .child(stale ? "The PR has new commits since this guide was written" : "Written by Claude from the diff"))
        .child(regenerate),
      div().flex_none().w_full().child(prose("summary", guide.summary)),
      heading("Review in this order"),
      ...guide.sections.map((section, i) => v_flex().flex_none().w_full().gap(6).p(10).rounded(8).bg(t.surface)
        .child(div().font_semibold().child(`${i + 1}. ${section.title}`))
        .child(prose(`why-${i}`, section.why))
        .child(prose(`look-${i}`, `**Look for:** ${section.look_for}`))
        .children(section.files.map((path, j) => {
          const file = open.files?.find((f) => f.path === path) ?? open.files?.find((f) => f.path.endsWith(path) || path.endsWith(f.path));
          if (!file) return h_flex().child(fileChip(path, `work-guide-file-${i}-${j}`));
          return this.fileBlock(file, `${i}-${j}`, t, {
            prefix: "work-guide-code", toggled: open.guideToggled, openByDefault: file.rows.length <= GUIDE_OPEN_ROWS,
          });
        }))
        .when(!open.files, (el) => el.child(div().text_size(11).text_color(open.filesError ? t.ansi1 : t.dim)
          .child(open.filesError ? `Could not load the diff: ${open.filesError}` : "Loading code…")))),
      heading(guide.nits.length ? `Nits ${guide.nits.length}` : "No nits"),
      ...guide.nits.map((nit, i) => v_flex().flex_none().w_full().gap(6).p(10).rounded(8).border_1().border_color(t.border)
        .child(h_flex().gap(8).items_center()
          .child(div().id(`work-nit-file-${i}`).flex_1().min_w(0).truncate().text_size(11).text_color(t.accent).cursor_pointer()
            .on_click((_e, cx) => this.jumpToFile(nit.path, cx)).child(`${nit.path.split("/").pop()}:${nit.line}`))
          .child(this.button(`work-nit-add-${i}`, "Add to review", t, (_e, cx) => {
            const draft = this.review.value().trimEnd();
            this.review.set_value(`${draft ? draft + "\n" : ""}- nit, \`${nit.path}:${nit.line}\`: ${nit.comment}\n`);
            open.send = null; cx.notify();
          })))
        .child(prose(`nit-${i}`, nit.comment))),
    ];
  }

  // Header actions take two clicks: the first arms the button, the second does it.
  act(key, work, cx) {
    const open = this.open, state = open.actions[key];
    if (state === "busy" || state === "done") return;
    if (state !== "confirm") {
      for (const other of Object.keys(open.actions)) if (open.actions[other] === "confirm") open.actions[other] = null;
      open.actions[key] = "confirm";
      cx.notify();
      return;
    }
    open.actions[key] = "busy";
    cx.spawn(async (cx) => {
      try {
        await work();
        open.actions[key] = "done";
        try { open.detail = await this.api.prDetail(open.item); } catch { /* keep the previous detail */ }
        this.refresh(cx);
      } catch (e) { open.actions[key] = String(e?.message ?? e); }
      if (this.open === open) cx.notify();
    });
    cx.notify();
  }

  // The actions this PR offers now: Approve when my review is requested, Merge when it is open.
  headerActions() {
    const open = this.open, { item, detail } = open, list = [];
    if (item.reviewable) {
      list.push({ key: "approve", label: "Approve", confirm: "Confirm approval", busy: "Approving…", done: "Approved ✓",
        work: () => this.api.review(item, "approve") });
    }
    // The plan is frozen once armed, so the labels survive the reload after merging.
    const plan = open.mergePlan ?? detail?.merge;
    if (open.actions.merge || (plan?.open && !plan.inQueue && !plan.auto)) {
      const words = plan.queue ? ["Add to queue", "Confirm add to merge queue", "Queueing…", "Queued ✓"]
        : plan.ready ? ["Merge", `Confirm ${plan.method} merge`, "Merging…", "Merged ✓"]
        : ["Merge when ready", `Confirm auto-merge (${plan.method})`, "Enabling…", "Auto-merge on ✓"];
      list.push({ key: "merge", label: words[0], confirm: words[1], busy: words[2], done: words[3],
        work: () => { open.mergePlan = plan; return this.api.merge(item, plan); } });
    }
    return list;
  }

  actionControls(actions, t) {
    const open = this.open, armed = actions.find((action) => open.actions[action.key] === "confirm");
    if (armed) return [
      div().id(`work-${armed.key}-confirm`).h(24).px(8).flex().flex_none().items_center().rounded(6).text_size(11)
        .bg(t.solid).text_color(t.solid_foreground).cursor_pointer()
        .on_click((_e, cx) => this.act(armed.key, armed.work, cx)).child(armed.confirm),
      this.button(`work-${armed.key}-cancel`, "Cancel", t, (_e, cx) => { open.actions[armed.key] = null; cx.notify(); }),
    ];
    return actions.map((action) => {
      const state = open.actions[action.key];
      if (state === "done") return div().flex_none().px(8).text_size(11).text_color(t.ansi2).child(action.done);
      if (state === "busy") return div().flex_none().px(8).text_size(11).text_color(t.dim).child(action.busy);
      return this.button(`work-${action.key}`, action.label, t, (_e, cx) => {
        if (action.key === "merge") open.mergePlan = open.mergePlan ?? open.detail?.merge;
        this.act(action.key, action.work, cx);
      });
    });
  }

  diffRow(row, t, gutter, height) {
    if (row.kind === "@") return div().w_full().h(height).flex_none().px(8).truncate().bg(t.raised).text_color(t.dim).child(unfuse(row.text));
    // Long lines wrap: a sideways scroll area here caught vertical trackpad scrolls and slid the code right.
    return h_flex().w_full().min_h(height).flex_none().gap(10).items_start()
      .when(row.kind === "+", (el) => el.bg(t.ansi2 + "18")).when(row.kind === "-", (el) => el.bg(t.ansi1 + "18"))
      .child(div().w(gutter).flex_none().text_right().text_color(t.dim).child(String(row.number)))
      .child(div().flex_1().min_w(0).pr(8).child(unfuse(row.text)));
  }

  // toggled: the set of paths the user flipped away from `openByDefault`.
  fileBlock(file, index, t, { prefix = "work-file", toggled = this.open.expanded, openByDefault = false } = {}) {
    const expanded = toggled.has(file.path) !== openByDefault;
    const size = Math.max(11, (settings().font_size ?? 13) - 2), char = size * 0.64, height = Math.ceil(size * 1.7);
    const rows = file.rows.slice(0, MAX_DIFF_ROWS), gutter = Math.ceil(5 * char);
    const parts = file.path.split("/"), name = parts.pop();
    return v_flex().flex_none().w_full().rounded(8).border_1().border_color(t.border).overflow_hidden()
      .child(h_flex().id(`${prefix}-${index}`).h(30).flex_none().px(8).gap(8).items_center().cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { if (toggled.has(file.path)) toggled.delete(file.path); else toggled.add(file.path); cx.notify(); })
        .child(div().w(10).flex_none().text_size(10).text_color(t.dim).child(expanded ? "▾" : "▸"))
        .child(h_flex().flex_1().min_w(0)
          .child(div().min_w(0).truncate().text_color(t.dim).child(parts.length ? parts.join("/") + "/" : ""))
          .child(div().flex_none().child(name)))
        .child(div().flex_none().text_size(11).text_color(t.ansi2).child(`+${file.add}`))
        .child(div().flex_none().text_size(11).text_color(t.ansi1).child(`−${file.del}`)))
      .when(expanded, (el) => el.child(file.binary || !rows.length
        ? div().px(10).py(6).border_t(1).border_color(t.border).text_size(12).text_color(t.dim)
          .child(file.binary ? "Binary file" : "No text changes")
        : v_flex().w_full().border_t(1).border_color(t.border)
          .font_family(settings().font_family ?? "JetBrains Mono").text_size(size).line_height(`${height}px`)
          .children(rows.map((row) => this.diffRow(row, t, gutter, height)))))
      .when(expanded && file.rows.length > rows.length, (el) => el.child(
        div().px(10).py(6).border_t(1).border_color(t.border).text_size(11).text_color(t.dim)
          .child(`${file.rows.length - rows.length} more lines not shown: use Open in browser`)));
  }

  filesBody(t) {
    const open = this.open;
    if (open.filesError) return [div().flex_none().text_color(t.ansi1).child(open.filesError)];
    if (!open.files) return [div().flex_none().text_color(t.dim).child("Loading diff…")];
    if (!open.files.length) return [div().flex_none().text_color(t.dim).child("No changed files")];
    const all = open.files.every((file) => open.expanded.has(file.path));
    return [
      h_flex().flex_none().items_center()
        .child(div().text_size(11).text_color(t.muted).child(`${open.files.length} files changed`))
        .child(div().flex_1())
        .child(this.button("work-expand-all", all ? "Collapse all" : "Expand all", t, (_e, cx) => {
          open.expanded = new Set(all ? [] : open.files.map((file) => file.path)); cx.notify();
        })),
      ...open.files.map((file, index) => this.fileBlock(file, index, t)),
    ];
  }

  tabStrip(t) {
    const open = this.open;
    const tab = (id, label, action) => div().id(`work-tab-${id}`).h(26).px(10).flex().flex_none().items_center().rounded(6)
      .text_size(12).cursor_pointer().bg(open.tab === id ? t.selected : t.background)
      .text_color(open.tab === id ? t.foreground : t.muted).hover((s) => s.bg(t.hover)).on_click(action).child(label);
    return h_flex().h(36).flex_none().px(8).gap(4).items_center().border_b(1).border_color(t.border)
      .child(tab("overview", "Overview", (_e, cx) => { open.tab = "overview"; cx.notify(); }))
      .child(tab("guide", "Guide", (_e, cx) => this.showGuide(cx)))
      .child(tab("files", open.files ? `Files changed ${open.files.length}` : "Files changed", (_e, cx) => this.showFiles(cx)));
  }

  button(id, label, t, action) {
    return div().id(id).h(24).px(8).flex().flex_none().items_center().rounded(6).text_size(11)
      .text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover)).on_click(action).child(label);
  }

  row(section, item, t) {
    return h_flex().id(`work-${section.id}-${item.key}`).h(28).flex_none().px(8).gap(8).items_center().rounded(7)
      .cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => this.show(item, cx))
      .child(div().flex_none().text_size(11).text_color(t.accent).child(item.tag))
      .child(div().flex_1().min_w(0).truncate().child(item.title))
      .child(div().flex_none().max_w(90).truncate().text_size(11).text_color(t.muted).child(item.note))
      .child(div().flex_none().w(26).text_right().text_size(11).text_color(t.dim).child(item.when));
  }

  section(section, t) {
    const empty = section.error ?? (section.loaded ? "Nothing here" : "Loading…");
    return v_flex().flex_none().pb(8)
      .child(h_flex().h(26).flex_none().px(8).gap(6).items_center()
        .child(div().text_size(11).font_semibold().text_color(t.muted).child(section.title))
        .child(div().text_size(11).text_color(t.dim).child(section.loaded && !section.error ? String(section.rows.length) : "")))
      .children(section.error ? [] : section.rows.map((item) => this.row(section, item, t)))
      .when(Boolean(section.error) || !section.rows.length, (el) => el.child(
        div().px(8).py(4).text_size(12).text_color(section.error ? t.ansi1 : t.dim).child(empty)));
  }

  listView(t) {
    const stamp = this.loading ? "Refreshing…"
      : this.updated ? `Updated ${this.updated.toTimeString().slice(0, 5)}` : "";
    return [
      h_flex().h(42).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
        .child(div().font_semibold().child("Work"))
        .when(this.api.demo, (el) => el.child(div().px(5).py(1).rounded(4).border_1().border_color(t.border)
          .text_size(10).text_color(t.muted).child("demo data")))
        .child(div().flex_1())
        .child(div().text_size(11).text_color(t.dim).child(stamp))
        .child(this.button("work-refresh", "Refresh", t, (_e, cx) => this.refresh(cx))),
      div().flex_1().min_h(0).relative()
        .child(v_flex().id("work-list").absolute().inset_0().overflow_y_scroll().p(6)
          .children(this.sections.map((section) => this.section(section, t))))
        .child(Scrollbar.vertical("work-list").absolute().inset_0()),
    ];
  }

  detailView(t) {
    const { item, detail, error, tab } = this.open;
    const actions = item.kind === "pr" ? this.headerActions() : [];
    const armed = actions.some((action) => this.open.actions[action.key] === "confirm");
    const failures = actions.filter((action) => !["confirm", "busy", "done", null].includes(this.open.actions[action.key]));
    const comments = detail?.comments.slice(-MAX_COMMENTS) ?? [];
    const hidden = (detail?.comments.length ?? 0) - comments.length;
    const markdown = (id, text) => TextView.markdown(`work-md-${item.key}-${id}`, text).selectable(true);
    return [
      h_flex().h(42).flex_none().px(8).gap(6).items_center().border_b(1).border_color(t.border)
        .child(this.button("work-back", "‹ Back", t, (_e, cx) => { this.open = null; cx.notify(); }))
        .child(div().text_size(12).text_color(t.accent).child(item.tag))
        .child(div().flex_1())
        .children(this.actionControls(actions, t))
        .when(!armed, (el) => el.child(this.button("work-browser", "Open in browser", t, () => this.api.openUrl(item.url)))),
      ...(item.kind === "pr" ? [this.tabStrip(t)] : []),
      ...failures.map((action) => div().flex_none().px(14).py(6).text_size(12).text_color(t.ansi1)
        .child(`${action.label} failed: ${this.open.actions[action.key]}`)),
      div().flex_1().min_h(0).relative()
        .child(v_flex().id(`work-detail-${tab}`).absolute().inset_0().overflow_y_scroll().p(14).gap(10)
          .child(div().flex_none().text_size(15).font_semibold().child(detail?.title ?? item.title))
          .when(tab === "files", (el) => el.children(this.filesBody(t)))
          .when(tab === "guide", (el) => el.children(this.guideBody(t)))
          .when(tab === "overview" && Boolean(error), (el) => el.child(div().flex_none().text_color(t.ansi1).child(error ?? "")))
          .when(tab === "overview" && !detail && !error, (el) => el.child(div().flex_none().text_color(t.dim).child("Loading…")))
          .when(tab === "overview" && Boolean(detail), (el) => el
            .child(h_flex().flex_none().flex_wrap().gap(6).children(detail.facts.map((fact) =>
              div().px(6).py(2).rounded(5).border_1().border_color(t.border).text_size(11).text_color(t.muted).child(fact))))
            .child(div().flex_none().w_full().child(detail.body?.trim()
              ? markdown("body", detail.body)
              : div().text_color(t.dim).child("No description")))
            .when(comments.length > 0, (el) => el
              .child(div().flex_none().pt(6).border_t(1).border_color(t.border).text_size(11).font_semibold().text_color(t.muted)
                .child(hidden > 0 ? `Last ${comments.length} of ${detail.comments.length} comments` : `Comments ${comments.length}`))
              .children(comments.map((comment, i) => v_flex().flex_none().w_full().gap(4).p(8).rounded(8).bg(t.surface)
                .child(h_flex().gap(6).text_size(11)
                  .child(div().font_semibold().child(comment.author))
                  .child(div().text_color(t.dim).child(`${ago(comment.at)} ago`)))
                .child(markdown(`c${i}`, comment.body)))))))
        .child(Scrollbar.vertical(`work-detail-${tab}`).absolute().inset_0()),
      ...(item.kind === "pr" ? [this.reviewBox(t)] : []),
    ];
  }

  render() {
    const t = theme();
    return v_flex().id("work").size_full().min_h(0).rounded(10).overflow_hidden().bg(t.background)
      .border_1().border_color(t.border).text_color(t.foreground).text_size(13)
      .children(this.open ? this.detailView(t) : this.listView(t));
  }
}
