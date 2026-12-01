# Workbench

Herdr's default window with one more button in the tab bar: **Work**. It opens a side
panel listing your open GitHub pull requests, the pull requests waiting for your review and
your open Linear issues. Click one to read it, read its diff, get a review guide with nits
written by Claude, comment, request changes, approve, and merge or add it to the merge queue,
without leaving the terminal window.

![Workbench](preview.png)

The preview shows demo data (see "Demo mode" below), not a real repository.

## What you see

Everything is Herdr's shipped `main` layout except two things.

- **Tab bar** (42px, top): after the Files and Changes buttons there is a third, Work, with
  an inbox icon. Same size and colors as the other two: 26px high, 12px text, `selected`
  background when its panel is open, `chrome` otherwise.
- **Side panel** (right, 520px, resizable 280 to 900px): a stack of three blocks, Files,
  Changes and Work. Work is the one shown first.

The Work panel is a rounded card (10px radius, `background` fill, 1px `border`), 13px text.

**List view**

- Header, 42px: "Work" in semibold, a "demo data" badge in demo mode, the time of the last
  load ("Updated 15:14" or "Refreshing…") and a Refresh button.
- Three sections, each with an 11px `muted` title and a count: "My open PRs", "Waiting for my
  review", "My Linear issues".
- One 28px row per item: the number or identifier in `accent` (`#485`, `ORB-214`), the title
  (truncated), a note in `muted` (repository name or "draft" for a PR, workflow state for an
  issue) and how long ago it changed (`12m`, `3h`, `2d`) in `dim`.
- An empty section says "Nothing here"; a failed one shows the error in red (`ansi1`).

**Detail view** (after clicking a row)

- Header, 42px: "‹ Back", the number or identifier, then on a pull request Approve (only
  when your review is requested) and a merge button, then "Open in browser".
- Pull requests have a 36px tab strip: Overview, Guide, Files changed (with the file count
  once the diff is loaded). Issues have no tabs.
- The title in 15px semibold, then the tab's content, scrollable.
- **Overview**: bordered 11px chips (state, "In merge queue" or "Auto-merge on", review
  decision, checks summary such as "14 checks passed", `+59 −2 in 3 files`,
  `branch → base`, `by author`; for an issue: state, priority, project, labels, assignee),
  the description rendered as Markdown, then the last 15 comments oldest first, each in a
  `surface` card with author and age.
- **Guide**: a line saying who wrote it ("Written by Claude from the diff", or in `blocked`
  color "The PR has new commits since this guide was written") with a Regenerate button; a
  summary paragraph; "Review in this order" with numbered `surface` cards, each holding a
  title, why the part exists, a bold "Look for:" paragraph, and the diff of every file in
  that section; then "Nits N" with one bordered card per nit: `file:line` in `accent`, an
  "Add to review" button and the comment.
- **Files changed**: "N files changed" with Expand all / Collapse all, then one bordered
  block per file: a 30px header (triangle, folder in `dim`, file name, `+N` in `ansi2`,
  `−N` in `ansi1`) and, when open, the diff in the terminal font two sizes smaller: hunk
  headers on `raised`, line numbers in `dim`, added lines tinted `ansi2` at 9% and removed
  lines `ansi1` at 9%.
- Pull requests end with a review box: a 76px text area ("Leave a comment…") and, right
  aligned, Request changes (only when your review is requested) and Comment. The buttons are
  `raised` and `dim` until something is typed.

## How it behaves

- The lists reload every 5 minutes while the window is visible, and when Refresh is clicked.
  The open pull request or issue reloads on the same timer, keeping the tab, the expanded
  files and the comment draft; its diff reloads only when the head commit changed.
- Clicking the Work button shows or hides the panel, exactly like Files and Changes; which
  panel a space had open is remembered per space.
- Clicking a file header opens or closes its diff. In the Guide, diffs of 200 rows or fewer
  start open and longer ones closed. In Files changed all start closed.
- A file name in a nit jumps to Files changed with that file open.
- "Add to review" appends `- nit, \`path:line\`: comment` to the review box. Nothing is
  posted until Comment or Request changes is clicked.
- The guide is written the first time the Guide tab is opened on a pull request, then kept
  in the mod's `localStorage` under `guide:<url>` and reused. Only Regenerate writes a new
  one.
- Approve, the merge button and Request changes take two clicks: the first turns the button
  into a solid "Confirm …" button with Cancel beside it, the second does it. While a header
  button is armed, the other header buttons and "Open in browser" step aside.
- The merge button reads "Add to queue" when the base branch has a merge queue, "Merge" when
  it has none and the pull request is ready, and "Merge when ready" (auto-merge) otherwise.
  It is hidden on drafts and on pull requests already queued or set to auto-merge. After it
  runs the label becomes "Queued ✓", "Merged ✓" or "Auto-merge on ✓" in `ansi2`.
- A failed action prints "<Label> failed: <message>" in red under the tabs; a failed comment
  prints "Not sent: <message>" above the review buttons and keeps the draft.
- Agent statuses are untouched: this layout shows them exactly as `main` does.

**Demo mode.** A file named `DEMO` in `mods/work/` replaces GitHub, Linear and Claude with
the made-up data in `demo.js` (six pull requests in `northwind/orbit`, six `ORB-` issues, one
sample diff and guide shared by every pull request). Approving, commenting, requesting
changes and queueing change only that in-memory copy. The file may hold JSON naming the view
to start on, for example `{"open": "review:0", "tab": "guide"}` (section `mine`, `review` or
`linear`, a row number, then `overview`, `guide` or `files`; with `files`, `"expand": true`
opens every diff). Delete the file to go live.

## Built from

- `layouts/workbench.json`: a clone of Herdr's `main`. Two differences: the `tabs` block uses the
  mod `work-tabs`, and the `panel-body` stack has a third child `{ "id": "work", "type":
  "block", "content": { "mod": "work" } }`, active by default, in a 520px `panel` that is
  not hidden.
- `themes/sorbet.json` (optional): a dark theme, near-black ground, off-white text, pastel
  terminal colours and a lavender gray accent. Copy it to `themes/` in Herdr's config folder and
  pick "sorbet" in the theme settings; the layout works with any theme.
- `mods/work-tabs/`: a clone of Herdr's `tabs` mod (0.1.18). Two edits: `"work"` is appended
  to the list of enabled panels, and one more
  `panelButton("work", "Work", "mods/work/work.svg")` follows the Changes button.
- `mods/work/` (`"place": "none"`):
  - `main.js`: the view. One `View` with a list state and an "open item" state. Everything
    it reads or does goes through one api object, `live` or `createDemo()`.
  - `util.js`: `ago`, `checksSummary`, `parseDiff` (unified diff to files with numbered rows).
  - `demo.js`: the demo data and an api of the same shape.
  - `guide.sh`: prints the guide as JSON for one pull request URL.
  - `work.svg`: the inbox icon, 24px viewBox, 1.5px stroke.
- Shipped mods used as they are: `spaces`, `agents`, `workspace-chrome`, `pane`, `files`,
  `changes`, `workspace-status`, `new-menu`.
- `herdr` functions: `exec`, `readTextFile`, `home`, `appHome`, `theme`, `settings`,
  `window`, `checking`. From `gpui-base`: `v_flex`, `h_flex`, `Scrollbar`,
  `TextView.markdown`, `TextareaState`, `Textarea`. Built-ins: `fetch`, `localStorage`.
- Programs it runs (all through `exec`, as the person):
  - `gh search prs --author=@me | --review-requested=@me --state=open --limit 30 --json …`
  - `gh pr view <url> --json …`, `gh pr diff <url>`
  - `gh api graphql` for the merge queue of the base branch, the default merge method and
    whether the pull request is queued
  - `gh pr review <url> --approve | --comment --body … | --request-changes --body …`,
    `gh pr comment <url> --body …` on your own pull requests
  - `gh pr merge <url>` (merge queue), or with `--merge | --squash | --rebase` and `--auto`
    when not ready
  - `open <url>`
  - `mods/work/guide.sh <url>`, which runs `gh`, `jq` and
    `claude -p --tools "" --strict-mcp-config --no-session-persistence --model sonnet
    --output-format json --json-schema …`
- Network: `fetch` to `https://api.linear.app/graphql` (`viewer.assignedIssues` without
  completed, canceled and duplicate states; `issue(id:)` for the detail), with the personal
  API key read from `~/.config/herdr-work/linear-api-key`.

## Watch out

- It needs `gh` logged in, `jq`, the `claude` CLI logged in, and a Linear personal API key
  saved in `~/.config/herdr-work/linear-api-key` (outside this folder on purpose, so it is
  never committed). Without the key only the Linear section fails, with a message naming
  the path. `open` is the macOS opener; use `xdg-open` on Linux.
- It reads a file outside its own folder (the key), runs programs and reaches the network.
  It posts reviews and merges as the person. Each guide sends the pull request's title,
  description and diff to Claude on the person's account.
- `guide.sh` cuts the diff at 250,000 bytes, so a very large pull request gets a guide for
  the first part only. Nit line numbers come from a model and can be off.
- Each file shows at most 600 diff rows; the rest is left to "Open in browser".
- Comments are on the whole pull request. There are no comments on a diff line, and inline
  review comments from others are not listed.
- Saved guides are never pruned.
- `work-tabs` is a frozen copy of Herdr's tab bar: it does not get later tab bar updates.
  Rebuild it from the current `tabs` mod if the two drift.
- `exec` has no stdin, which is why the guide is a shell script that pipes into `claude`.
- A scroll area needs a definite height: the lists sit in an `absolute().inset_0()` child of
  a `relative().flex_1().min_h(0)` box, as the shipped Changes mod does.
- `herdr-app check` runs `init()` for real: the first load is behind `if (checking()) return`.
- In demo mode every pull request shows the same diff and guide.
- Diff lines wrap; there is no sideways scrolling. A sideways scroll area inside the
  vertical one caught trackpad scrolls and slid the code to the right.
- Code fonts with ligatures fuse `===` or `=>` into one glyph that is drawn over the text
  after it. Diff text gets a zero-width non-joiner (U+200C) between adjacent operator
  characters to keep them apart.

## Done when

- `herdr-app check mods/work` and `herdr-app check mods/work-tabs` pass, and
  `herdr-app status` lists no errors after switching to the layout.
- The tab bar shows Files, Changes, Work; clicking Work opens and closes the panel.
- With a `DEMO` file: the list shows 3 + 3 + 6 rows and the "demo data" badge; `#485` opens
  with Approve and "Add to queue" in the header; the Guide tab shows three sections with
  their code and three nits; Files changed shows `cache.ts +27 −0`, `service.ts +10 −2`,
  `cache.test.ts +22 −0`; Approve then "Add to queue" adds the "Approved" and
  "In merge queue" chips and removes `#485` from the list on the next load.
- Without it: the three sections fill from `gh` and Linear, and opening a real pull request
  shows its description, diff and a generated guide.
