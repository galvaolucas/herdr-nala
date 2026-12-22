# Nala the cat

Herdr's default window, dressed after Nala, a calico cat, with three additions. A **Work**
button in the tab bar opens a side panel listing your open GitHub pull requests, the pull
requests waiting for your review and your open Linear issues. Click one to read it, read its
diff, get a review guide with nits written by Claude, ask someone to review it, update its
branch, comment, request changes, approve, and merge or add it to the merge queue, without
leaving the terminal window. The panel tells you when Copilot publishes a review on any listed
pull request. In the sidebar, under Agents, a **Docker** section lists the containers on this
machine with a button to stop or start each, and clicking one shows its logs in a **Logs**
tab of the side panel. And **Nala** herself: after 5 minutes without input she comes to sit in
the bottom right corner swaying her tail, her face hops wherever an agent is working, and the whole
window wears her colors: near-black, orange and cream.

![Nala the cat](preview.png)

![Docker section](preview-docker.png)

![Nala and the working mark](preview-nala.png)

The previews show demo data (see "Demo mode" below), not a real repository or machine.

## What you see

Everything is Herdr's shipped `main` layout except these.

- **Colors**: the layout's own theme, `themes/nala-the-cat.json`. Terminal and cards
  `#120e0b`, canvas `#0d0a08`, sidebar and bars `#090706`, surfaces `#1a1410`, raised and
  hover `#2a2019`, selected rows `#3a2416`, borders `#3a2a1f`, text `#f6f2ea` (muted
  `#c9bfb2`, dim `#8a7f78`), accent, cursor and solid buttons `#d88a3c` with `#120e0b` text.
  Working `#e9c46a`, blocked `#e8837a`, done `#b9c27a`, idle `#7d6f66`. The 16 terminal
  colors are warmed to match but stay distinct: red `#e8837a`, green `#b9c27a`, yellow
  `#e9c46a`, blue `#a9b8c4`, magenta `#c98d88`, cyan `#b8a24a`.
- **Nala** (bottom right corner, 112 by 96px, no card or border behind her): a calico sitting
  upright, facing you. Head: black on your left, orange on your right, a black blaze down to
  the nose, white muzzle, amber eyes, pink inside the ears. Body: orange with black and dark
  brown patches, white chest and front paws. Tail: black with an orange band, standing up at
  her right. Every shape has a 0.7px `#8a7f78` outline so the black parts show on the dark
  ground.
- **Working mark**: wherever Herdr shows a spinner for a working agent (the agents list, the
  tab, the pane header) and in the Docker section, there is Nala's face, 16px, hopping.

- **Tab bar** (42px, top): after the Files and Changes buttons there is a third, Work, with
  an inbox icon. Same size and colors as the other two: 26px high, 12px text, `selected`
  background when its panel is open, `chrome` otherwise.
- **Side panel** (right, 520px, resizable 280 to 900px): a stack of three blocks, Files,
  Changes and Work. Work is the one shown first.
- **Sidebar** (left, 268px): under Spaces and Agents there is a third list, Docker. The three
  share the height by weight 1 : 1 : 0.7, Docker never under 70px.

The Work panel is a rounded card (10px radius, `background` fill, 1px `border`), 13px text.

**List view**

- Header, 42px: "Work" in semibold, a "demo data" badge in demo mode, the time of the last
  load ("Updated 15:14" or "Refreshing…") and a Refresh button.
- Four sections, each with an 11px `muted` title and a count: "My open PRs", "Waiting for my
  review", "Reviewed by me, still open" (open pull requests you reviewed that are not yours
  and are not waiting for you again) and "My Linear issues".
- A pull request's number sits on a 4px rounded badge when it is approved (`#d0fcb3`, dark
  text) or in the merge queue (`#6564db`, cream text; the queue wins over approved).
- One 28px row per item: the number or identifier in `accent` (`#485`, `ORB-214`), the title
  (truncated), a note in `muted` (repository name or "draft" for a PR, workflow state for an
  issue) and how long ago it changed (`12m`, `3h`, `2d`) in `dim`.
- A pull request with a Copilot review you have not opened yet carries a "Copilot reviewed"
  chip before the note: 10px `accent` text with a 1px `accent` border and a 4px radius.
- An empty section says "Nothing here"; a failed one shows the error in red (`ansi1`).

**Detail view** (after clicking a row)

- Header, 42px: "‹ Back", the number or identifier, then on a pull request Approve (only
  when your review is requested), "Update branch" (only while the branch lacks commits of
  its base) and a merge button, then "Copy link" (puts the URL on the clipboard and reads
  "Link copied ✓" for two seconds) and "Open in browser".
- Pull requests have a 36px tab strip: Overview, Guide, Files changed (with the file count
  once the diff is loaded). Issues have no tabs.
- The title in 15px semibold, then the tab's content, scrollable.
- **Overview**: a stack of `surface` cards (8px radius, 1px `border`), each headed by a 6px
  dot and an 11px label in the card's color. **Status** holds 11px tinted chips (the color as
  text on a 11% wash of itself): state, "In merge queue" or "Auto-merge on", review decision,
  "Merge conflicts" when GitHub cannot merge it,
  checks summary such as "14 checks passed", `+59 −2 in 3 files`, `branch → base`,
  "4 commits behind main" when it is, `by author`; for an issue: state, priority, project, labels, assignee. Good news is `ansi2`
  (Open, Approved, checks passed), bad `ansi1` (Closed, Changes requested, Merge conflicts, checks failing),
  waiting `ansi3` (Review required, checks running), queued `ansi4`, Merged `ansi5`, the branch
  `ansi6`, anything else `muted`; the diff chip shows `+N` in `ansi2` and `−N` in `ansi1`.
  **Reviewers** (pull requests) holds one chip per reviewer, `login · state`, colored by what
  they said (approved `ansi2`, changes requested `ansi1`, commented `ansi4`, requested
  `ansi3`), or "None yet". On your own pull requests a "+ Add reviewer" button follows the
  chips. It opens a `raised` box with a 28px filter field, Cancel, and up to 8 matching
  people, one 26px row each: login, then the name in `dim`. The
  description is rendered as Markdown, one card per heading it has (the text before the first
  heading is "Description"). Then the last 15 comments oldest first, each in its own card with
  the author in `accent` (Copilot in `ansi5`) and the age.
- **Guide**: a line saying who wrote it ("Written by Claude from the diff", or in `blocked`
  color "The PR has new commits since this guide was written") with a Regenerate button; a
  summary paragraph; "Review in this order" with numbered `surface` cards, each holding a
  title, why the part exists, a bold "Look for:" paragraph, and the diff of every file in
  that section.
- **Nits** ("Nits N" once the guide is there): the same first line and Regenerate button,
  then one bordered card per nit: `file:line` in `accent`, a "Copy prompt" button, an
  "Add to review" button and the comment; "No nits" when there are none. Guide and Nits are
  two halves of one guide: opening either writes it, Regenerate on either renews both.
- **Files changed**: "N files changed" with Expand all / Collapse all, then one bordered
  block per file: a 30px header (triangle, folder in `dim`, file name, `+N` in `ansi2`,
  `−N` in `ansi1`) and, when open, the diff in the terminal font two sizes smaller: hunk
  headers on `raised`, line numbers in `dim`, added lines tinted `ansi2` at 9% and removed
  lines `ansi1` at 9%.
- Pull requests end with a review box: a 76px text area ("Leave a comment…") and, right
  aligned, Request changes (only when your review is requested) and Comment. The buttons are
  `raised` and `dim` until something is typed.

**Docker section** (sidebar, under Agents; `chrome` fill, 1px `border` on top, 13px text)

- Header, 41px: "Docker" in 11.5px medium `dim`, then "4 of 6 running".
- One 30px row per container, running or not, sorted by compose project then name: a 7px
  status dot, the compose service name (the container name when it has none), `· project`
  in `dim` only when the containers come from more than one project, the published host
  ports in 11px `dim` (`:8080`) while it runs, and a 12px button: a square in `blocked` to
  stop a running container, a triangle in `done` to start a stopped one.
- The dot is solid `done` when running, solid `blocked` when unhealthy, solid `working`
  when paused, Nala's hopping face while restarting or while a start or stop is under way, and a
  hollow ring in `idle` when stopped. Stopped containers have their name in `muted`.
- Without containers it says "No containers."; without Docker, "Docker is not running." or
  "Docker is not installed.".
- When the sidebar is narrowed to its rail (under 160px) only the dots are shown.

**Logs tab** (side panel, after Work; `surface` fill, 13px text)

- The tab bar shows a fourth button, Logs, while at least one container runs, and while the
  panel is open on it.
- Top row, 42px, scrolling sideways: one 24px chip per running container (a 6px dot and the
  service name), the chosen one on `selected`. A stopped container gets a chip only while it
  is the chosen one.
- Second row: the container name, its status and "live" or "paused" in 11.5px `dim`, then
  three bordered 12px buttons: Pause (Resume), End, Copy ("Copied ✓" for 1.5 seconds).
- Below, on `canvas`, the last 400 lines in the terminal font at 12px, wrapping: `muted`,
  lines with error, fatal, panic, exception or traceback in `blocked`, lines with warn or
  warning in `working`. "Loading…" until the first read; "This container has not written any
  logs." when empty; Docker's message in `blocked` when the read fails.

**Standup board** (a fourth tab bar button, Standup, after Work; it takes the whole work
area, where the terminals and the side panel are; `background` fill, 10px corners, 20px padding)

- Top: a 12px `dim` breadcrumb "Projects / <team name> / <team key> board"; then "Daily
  Standup ☕" at 22px bold with the date ("Tuesday, Dec 22") in 12.5px `muted`; on the
  right a two-way switch "Done: since last standup" / "Done: this week" and a reload button
  with the time of the last load.
- Filter row: the people as overlapping 32px round photos (2px ring in `background`, `accent`
  on the speaker, faded once they have spoken), then two 28px quick filters, "Everyone" and
  "Group: Assignee" (`accent` tint when on), a nudge chip when it applies ("🚧 2 blocked",
  "👀 Review pile is growing" when In Review is over twice In Progress and over 4). On the
  right a `surface` card with Nala's face (30px, hopping while someone speaks), a line and a
  sub line or the turn bar, ◀ (from the second speaker), 🎲, and the primary button:
  "▶ Start", "Next ▶", "Finish 🏁", or "↺ Again" once done.
- Column headers: four equal 38px `surface` boxes, 8px apart: a color dot (Todo `ansi4`,
  In Progress `ansi3`, In Review `ansi5`, Done `ansi2`), the name in 11.5px uppercase
  semibold `muted`, the count in `dim`; Done ends with a green ✓.
- Swimlanes, scrolling under the headers: per person a 34px header (▾/▸, 24px photo, name,
  "N issues", a pulsing "🎤 SPEAKING" lozenge, "✓ DONE" once they spoke, and the 🔨 👀 🚀
  counts when folded), then the four cells: `surface`, 6px corners, cards 6px apart.
- Cards: `background`, 1px `border` (`ansi1` when blocked), 6px corners, 10px padding. The
  title at 13px (`muted` when done); lozenges (10px bold uppercase on a 14% tint): 🚧
  BLOCKED, 🐢 QUIET 7D (In Progress or In Review untouched for 5 days), up to two other
  labels; a bottom row with a 16px type square (Bug ● `ansi1`, Feature ★ `ansi2`,
  Improvement ↑ `ansi4`, anything else ✓ `ansi6`), the key (struck through when done),
  "19h ago" in green on Done, a priority mark (Urgent ⇈ and High ↑ `ansi1`, Medium =
  `ansi3`, Low ↓ `ansi4`, none · ) and the assignee's 22px photo.
- Narrower than 760px the board becomes one column at a time with a four-way switch.

## How it behaves

- The lists reload every 5 minutes while the window is visible, and when Refresh is clicked.
  The open pull request or issue reloads on the same timer, keeping the tab, the expanded
  files and the comment draft; its diff reloads only when the head commit changed.
- Clicking the Work button shows or hides the panel, exactly like Files and Changes; which
  panel a space had open is remembered per space.
- Clicking a file header opens or closes its diff. In the Guide, diffs of 200 rows or fewer
  start open and longer ones closed. In Files changed all start closed.
- A file name in a nit jumps to Files changed with that file open.
- "Copy prompt" puts a short prompt on the clipboard, to paste into an agent: "Address this
  review nit on <PR URL>", then `File: path:line` and `Nit: comment`. The button reads
  "Prompt copied ✓" for two seconds.
- "+ Add reviewer" loads the people who can be assigned in that repository (the first 100),
  without the author and those whose review is already requested. Typing filters by login or name; a click, or
  Enter for the first match, requests that person's review at once. The row reads
  "Requesting…", then the picker closes, the chip appears and "Review requested from
  <login> ✓" shows beside it. A failure prints "Reviewer not added: <message>" and keeps the picker open.
- Every minute while the window is visible the panel asks GitHub for Copilot's latest review
  on every listed pull request, yours and those waiting for you. A review newer than the last
  one you looked at reloads the lists and the open item, posts a Herdr notification
  ("Copilot reviewed #485" with the title) and puts the "Copilot reviewed" chip on the row
  until you open it. A review on the pull request you have open reloads it with no chip. The
  first time a pull request is seen, the review it already has is the baseline and is not
  announced.
- Docker: the list is read again every 5 seconds while the window is visible, so containers
  started or stopped elsewhere show up. Clicking a button runs the start or stop at once,
  with no confirmation; the button is `dim` and does nothing until the command returns. A
  failure puts "failed" in `blocked` on the row, with Docker's message in the tooltip. A
  row's tooltip is otherwise the container name and its status ("Up 3 hours"). Clicking
  the header folds the section. Clicking a row (not its button) opens the side panel on
  the Logs tab for that container, running or not.
- Logs: read again every 2 seconds while the tab is on screen and not paused. The view stays
  at the end as lines arrive unless it was scrolled up; End goes back there. Copy puts the
  lines on screen in the clipboard. With no container chosen, the first running one shows.
- "Add to review" appends `- nit, \`path:line\`: comment` to the review box. Nothing is
  posted until Comment or Request changes is clicked.
- The guide is written the first time the Guide tab is opened on a pull request, then kept
  in the mod's `localStorage` under `guide:<url>` and reused. Only Regenerate writes a new
  one.
- Approve, Update branch, the merge button and Request changes take two clicks: the first turns the button
  into a solid "Confirm …" button with Cancel beside it, the second does it. While a header
  button is armed, the other header buttons and "Open in browser" step aside.
- "Update branch" merges the base branch into the pull request's branch on GitHub (a merge
  commit, not a rebase). Its confirm button reads "Confirm merge of main into this branch";
  afterwards it reads "Branch updated ✓". It is also offered when the panel could not tell
  how far behind the branch is, as for a branch in a fork.
- The merge button reads "Add to queue" when the base branch has a merge queue, "Merge" when
  it has none and the pull request is ready, and "Merge when ready" (auto-merge) otherwise.
  It is hidden on drafts and on pull requests already queued or set to auto-merge. After it
  runs the label becomes "Queued ✓", "Merged ✓" or "Auto-merge on ✓" in `ansi2`.
- A failed action prints "<Label> failed: <message>" in red under the tabs; a failed comment
  prints "Not sent: <message>" above the review buttons and keeps the draft.
- Agent statuses are as in `main` (blocked: a "Needs you" badge; done: a solid dot; idle: a
  ring) except working: Nala's face hops 5px up and down, about twice a second, in place of
  the turning ring.
- Nala's tail sways: the tip swings about 14px to the right and back every 1.8 seconds, the
  base stays put, the rest bends in between. She can be dragged anywhere in the window and
  stays where dropped. Clicks on her do not reach what is under her. She only comes after 5
  minutes without a key, click or scroll anywhere on the Mac (up to 20 seconds late), and
  leaves within 2 seconds of the next one. With `ALWAYS = true` in `mods/cat/main.js` she is
  always there.

**Standup board.** Clicking Standup hides the `main` and `panel` blocks and shows
`standup-board`; clicking it again, a tab or a side panel button hides the board and shows
`main` again, and the panel if it was open before. The board reloads every 2 minutes while
the window is visible. Blocked (any started state named like "block") sits in In Progress.
Done holds issues completed since midnight of the previous working day (Friday on Mondays),
or in the last 7 days. 🎲 shuffles the speaking order (Nala "picks" the first); Start gives
the first person the floor: the faces ring them, their lane opens and every other lane folds
(click one to peek), and a bar fills over 2 minutes, green, then yellow after 1:30, then red
with ⏰. Next marks them done and moves on; the last Next shows a random closing line.
Clicking a face hands them the floor; clicking the speaker's face goes back to everyone.
"Group: None" drops the lanes for one board of everyone's cards. A card opens its issue in the
browser. Keys while the board has the keyboard: n, → or space next; p or ← back; s shuffle;
r reload; Esc everyone.

**Demo mode.** A file named `DEMO` in `mods/work/` replaces GitHub, Linear and Claude with
the made-up data in `demo.js` (six pull requests in `northwind/orbit`, six `ORB-` issues, one
sample diff and guide shared by every pull request). Approving, commenting, requesting
changes and queueing change only that in-memory copy. The file may hold JSON naming the view
to start on, for example `{"open": "review:0", "tab": "guide"}` (section `mine`, `review`, `reviewed` or
`linear`, a row number, then `overview`, `guide`, `nits` or `files`; with `files`, `"expand": true`
opens every diff). Delete the file to go live. In demo mode the reviewer picker offers four
made-up people and Copilot never reviews. A `DEMO` file in `mods/docker/` does the same for
the Docker section: six made-up `orbit` containers, four running, whose buttons only change
that in-memory copy, and whose logs are 41 made-up lines.

## Built from

- `layouts/nala-the-cat.json`: a clone of Herdr's `main`. The `tabs` block uses the mod
  `work-tabs`, `agents` is `nala-agents`, the pane header is `nala-pane`, the root has
  `"floating": [{ "id": "cat", "content": { "mod": "cat" }, "edge": "bottom", "align": "end" }]`,
  and the `panel-body` stack has a third child `{ "id": "work", "type":
  "block", "content": { "mod": "work" } }`, active by default, in a 520px `panel` that is
  not hidden. And `sidebar-lists` has a third child after `agents`: `{ "id": "docker",
  "type": "block", "content": { "mod": "docker" }, "size": { "weight": 0.7 }, "min": 70 }`.
  The `panel-body` stack has a fourth child, `{ "id": "logs", "type": "block", "content":
  { "mod": "docker-logs" } }`.
- Both layouts: `work-body` has a block after `main`, `{ "id": "standup-board", "type":
  "block", "content": { "mod": "standup" }, "hidden": true }` (with the layout's card look);
  `work-tabs` toggles it with `layout.hide` / `layout.show` on `main`, `panel` and
  `standup-board`, and skips its per-space panel memory while the board shows.
- `layouts/nala-glass.json` (optional): the same tree as frosted glass, every piece floating
  on the blurred desktop with one dark brown glass. Root: `"window_blur": true`,
  `"theme": "nala-glass"`, `"padding": 12`, `"gap": 12`, a 0px divider,
  `"terminal_opacity": 0` (the terminal paints no background of its own), and `colors`
  overriding the theme with alpha: `canvas` `#0000004d` (the desktop, dimmed), `background`
  and `chrome` `#00000000` (the cards the mods draw are see-through), `surface` `#ffffff10`,
  `popover` `#1f1813ea`, `raised` `#ffffff1c`, `hover` `#ffffff24`, `selected` `#d88a3c40`,
  `border` `#ffffff14`, `input` `#ffffff45`, `muted` `#e4dacd`, `dim` `#b3a79c`. The
  `sidebar`, `tabs`, `panel` and `status` nodes each get `"background": "#2b1f17a6"`, a
  border `{ "width": 1, "color": "#ffffff3d" }`, a radius (20, 21, 20, 14) and a shadow (`lg`,
  `lg`, `lg`, `md`); `work` and `work-body` have `"gap": 12` and `work-body` no padding; the
  pane frame has the same background and rim, radius 18, gap 12, shadow `lg` and
  `"focus": { "width": 1, "color": "#ffffff70" }`.
  `themes/nala-glass.json` is a copy of the layout's theme under the glass layout's name.
- `themes/nala-the-cat.json`: named like the layout, so it is the layout's own theme.
  `themes/sorbet.json` (optional) is another dark theme: near-black, off-white, pastels and a
  lavender gray accent.
- `mods/cat/` (`"place": "none"`): `main.js` plays three roles by `props().role`. The floating
  copy ("watch") draws nothing; at start it opens the mod as a see-through overlay the size of
  the window ("probe": `openOverlay({ kind: "window", frame: "none", width: 1, height: 1 })`),
  which reads the window size from `on_size_change`, closes itself and opens Nala ("cat") as
  a frameless overlay window with `key: "nala"` at the bottom right. Art: `nala-body.svg`
  (48 unit viewBox, drawn 96px), `cat-face.svg` (24 units; her head at 48px and the working
  mark at 16px), both shown with `image()` so they keep their colors. The tail is 30 or so
  overlapping round `div`s, 9px, each with a 12px outline bead behind it, each with a native
  `.loop("left", …)` whose reach grows with the square of its way up the tail.
- `mods/nala-agents/` and `mods/nala-pane/`: clones of Herdr's `agents` and `pane` mods
  (0.1.18). One edit each: the working spinner is `jumpingCat(16)`, a 16px box holding
  `image("mods/cat/cat-face.svg")` with `.loop("top", { from: 2, to: -3, period: 520 })`.
- `mods/work-tabs/`: a clone of Herdr's `tabs` mod (0.1.18). The same `jumpingCat` edit, and two more: `"work"` is appended
  to the list of enabled panels, and one more
  `panelButton("work", "Work", "mods/work/work.svg")` follows the Changes button.
- `mods/work/` (`"place": "none"`):
  - `main.js`: the view. One `View` with a list state and an "open item" state. Everything
    it reads or does goes through one api object, `live` or `createDemo()`.
  - `util.js`: `ago`, `checksSummary`, `parseDiff` (unified diff to files with numbered rows),
    `bodySections` (a Markdown description split at its headings).
  - `demo.js`: the demo data and an api of the same shape.
  - `guide.sh`: prints the guide as JSON for one pull request URL.
  - `work.svg`: the inbox icon, 24px viewBox, 1.5px stroke.
- `mods/docker/` (`"place": "none"`): `main.js`, one `View` holding the container list, a
  map of containers with a command under way and a map of failures; `play.svg` and
  `stop.svg`, 24px viewBox, 2px stroke. It uses `mods/cat/cat-face.svg` (the same hopping
  face while a start or stop runs) and `mods/workspace-chrome/chevron-right.svg`, and reads the sidebar's width from `layout()` as `agents` does.
  It shares the list with `setShared("docker", { demo, containers })` and the clicked
  container's id with `setShared("docker.logs", id)`.
- `mods/docker-logs/` (`"place": "none"`): `main.js`, one `View` holding the lines of the
  chosen container and a `ScrollHandle`; `logs.svg`, the tab's icon, 16px viewBox. It reads
  `shared("docker")` and `shared("docker.logs")`, and `work-tabs` reads `shared("docker")`
  to decide whether the Logs button shows.
- `mods/standup/` (`"place": "none"`, `"focusable": true`, a palette entry "Standup board"
  that opens it in a tab): `main.js`, one `View`; `standup.svg`, the button's icon (three
  bars of falling height), 24px viewBox, 1.5px stroke. One Linear GraphQL call per load:
  `team(id:)` with its members (`displayName`, `avatarUrl`, `active`), `issues` in
  unstarted and started states (first 250) and `issues` with `completedAt >= since`
  (first 150). The team key and people come from `~/.config/herdr-work/standup.json`, else
  `viewer.teams(first: 1)` and every active member. Photos are fetched once with
  `curl` into `data/standup-avatars/<user id>.png` under the Herdr home (outside `mods/`, so
  a download does not reload the mod) and drawn with `image()` in a round box. Nala's face
  is `mods/cat/cat-face.svg`.
- Shipped mods used as they are: `spaces`, `workspace-chrome`, `files`, `changes`,
  `workspace-status`, `new-menu`.
- `herdr` functions: `exec`, `readTextFile`, `home`, `appHome`, `theme`, `settings`,
  `window`, `layout`, `checking`, `notify`, `props`, `openOverlay`, `closeOverlay`. From `gpui-base`: `v_flex`, `h_flex`,
  `Scrollbar`, `TextView.markdown`, `TextareaState`, `Textarea`, `InputState`, `Input`.
  Built-ins: `fetch`, `localStorage`, `cx.write_to_clipboard`, `cx.timer`.
- `localStorage` of `work`: `guide:<url>` (the saved guide) and `copilot-seen` (pull request
  URL to the time of the last Copilot review you looked at, `""` for none; entries of pull
  requests no longer listed are dropped).
- Programs it runs (all through `exec`, as the person):
  - `gh search prs --author=@me | --review-requested=@me --state=open --limit 30 --json …`
    and `gh search prs --reviewed-by=@me … -- -author:@me -review-requested:@me`; after
    each, one `gh api graphql` call with an aliased `resource(url:)` per pull request
    reading `reviewDecision` and `isInMergeQueue` (the search returns neither)
  - `gh pr view <url> --json …`, `gh pr diff <url>`
  - `gh api graphql` for the merge queue of the base branch, the default merge method and
    whether the pull request is queued
  - `gh pr review <url> --approve | --comment --body … | --request-changes --body …`,
    `gh pr comment <url> --body …` on your own pull requests
  - `gh pr merge <url>` (merge queue), or with `--merge | --squash | --rebase` and `--auto`
    when not ready
  - `gh pr update-branch <url>`, and `gh api graphql` for
    `repository.ref(qualifiedName: <base>).compare(headRef: <head>).behindBy`
  - `gh api graphql` for `repository.assignableUsers(first: 100)`, and
    `gh api -X POST repos/<owner>/<repo>/pulls/<number>/requested_reviewers -f reviewers[]=<login>`
  - one `gh api graphql` call per minute with an aliased `resource(url:)` per listed pull
    request, reading `reviews(last: 30)`; Copilot's reviews are the ones whose author login
    is `copilot-pull-request-reviewer`
  - `docker ps -a --format <ID, Names, State, Status, the com.docker.compose.project and
    com.docker.compose.service labels, Ports, tab separated>` every 5 seconds;
    `docker start <id>` and `docker stop <id>`
  - `sh -c 'docker logs --tail 400 <id> 2>&1'` every 2 seconds while the Logs tab is open
    (through `sh` so stdout and stderr keep their order)
  - `open <url>`
  - `mods/work/guide.sh <url>`, which runs `gh`, `jq` and
    `claude -p --tools "" --strict-mcp-config --no-session-persistence --model sonnet
    --output-format json --json-schema …`
- Network: `fetch` to `https://api.linear.app/graphql` (`viewer.assignedIssues` without
  completed, canceled and duplicate states; `issue(id:)` for the detail), with the personal
  API key read from `~/.config/herdr-work/linear-api-key`.

## Watch out

- The Docker section needs the `docker` CLI and a running Docker; without them the rest
  works and the section says why it is empty. Stop has no confirmation and a stopped
  database takes whatever depended on it down with it. A stop can take 10 seconds or more
  (Docker's grace period); the command is given 60. Containers are started and stopped one
  by one: there is no button for a whole compose project, and no remove or restart.
- Logs are the last 400 lines read again in full every 2 seconds, not a stream: older lines
  are not reachable, there is no search, and the text cannot be selected (hence Copy).
  Terminal colors are stripped. A separate window for the logs worked too, but Esc does not
  close a window and it covered the terminal.
- Requesting a review notifies that person on GitHub at once and the panel cannot undo it;
  remove a reviewer in the browser. Only the first 100 assignable people are offered, and
  no teams.
- Copilot reviews are found by polling, so up to a minute late, and not at all while the
  window is hidden (the next visible poll catches up). The "seen" times are saved but the
  "already announced" list is not: after restarting Herdr, a Copilot review you have not
  opened is announced once more.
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
- `work-tabs`, `nala-agents` and `nala-pane` are frozen copies of Herdr's mods: they do not
  get later updates. Rebuild them from the current `tabs`, `agents` and `pane` if they drift.
- A floating block always gets Herdr's card (background, border, shadow) and a mod cannot
  read the window size, which is why Nala is an overlay window placed by a probe. She is
  opened again on every start and every save of the mod; `key` makes the new one replace
  the old. A layout switch closes her.
- Only `opacity`, `width`, `height`, `left` and `top` can be animated natively: no rotation.
  A tail drawn as one picture can only slide; the string of beads is what lets it bend.
  Fading between two drawn poses shows both half-transparent in between and looks bad.
- `image()` loads a picture a moment after the first frame: a capture taken at once is empty.
- Nala's idle watch reads macOS's `HIDIdleTime` with `ioreg`: it is the whole
  Mac's idle time, not Herdr's, and on other systems she never comes.
- `exec` has no stdin, which is why the guide is a shell script that pipes into `claude`.
- A sideways scroll row (`overflow_x_scrollbar`) with no height takes all the height left:
  the Logs tab's chips row has `h(42)`.
- A scroll area needs a definite height: the lists sit in an `absolute().inset_0()` child of
  a `relative().flex_1().min_h(0)` box, as the shipped Changes mod does.
- The standup board's photos live outside the mod folder on purpose: a file saved under
  `mods/<name>/` reloads that mod, and a hidden folder there was not drawn by `image()`.
- The `people` list in the config limits the board; issues assigned to anyone else, or to
  nobody, are left out. The first 250 open issues are read, no more.
- The turn clock re-renders once a second while someone speaks, and only then.
- `herdr-app check` runs `init()` for real: the first load is behind `if (checking()) return`.
- In demo mode every pull request shows the same diff and guide.
- Diff lines wrap; there is no sideways scrolling. A sideways scroll area inside the
  vertical one caught trackpad scrolls and slid the code to the right.
- Code fonts with ligatures fuse `===` or `=>` into one glyph that is drawn over the text
  after it. Diff text gets a zero-width non-joiner (U+200C) between adjacent operator
  characters to keep them apart.

- A theme named like a layout is offered only to that layout, and a second layout does not
  pick it up by itself: `nala-glass` names its theme in the root and ships its own copy.
  Without it the glass layout fell back to the default theme (blue accent).
- Theme files take `#rrggbb` only; colors with alpha go in the layout's `colors`.
- In the glass layout the side panel's mods draw their own card (`background` fill, 10px
  corners) inside the 20px rounded node: with a visible `background` the two corners
  disagree. A transparent `background` and a faint `border` leave only the node's shape.
  The terminal paints the theme's `background` whatever its alpha, hence `terminal_opacity` 0.
- `herdr-app shot` captures the app without the desktop behind it, so the blur cannot be
  checked from a capture: the see-through parts come out plain.

## Done when

- `herdr-app check` passes for `mods/work`, `mods/work-tabs`, `mods/docker`, `mods/docker-logs`, `mods/cat`,
  `mods/nala-agents`, `mods/nala-pane` and `mods/standup`, and
  `herdr-app status` lists no errors after switching to the layout.
- After 5 minutes without input (or at once with `ALWAYS = true`) Nala sits in the bottom
  right corner with no card behind her and her tail sways; `herdr-app status` lists one
  overlay, `cat`, and none again a few seconds after the next key or click. A working agent shows her hopping face in the
  agents list, its tab and its pane header. The focused pane's border is orange.
- The tab bar shows Files, Changes, Work, Standup; clicking Work opens and closes the panel.
  Clicking Standup replaces the terminals and panel with four columns and a lane per
  person; Start rings the first face and folds the other lanes, the bar fills over 2
  minutes; clicking Standup again brings the terminals back. With a
  container running it also shows Logs; clicking a container in the sidebar opens the panel
  on that container's last lines, and new lines appear within 2 seconds.
- With a `DEMO` file: the list shows 3 + 3 + 0 + 6 rows (two of your own on a green badge) and the "demo data" badge; `#485` opens
  with Approve and "Add to queue" in the header; the Guide tab shows three sections with
  their code and the Nits tab three nits; Files changed shows `cache.ts +27 −0`, `service.ts +10 −2`,
  `cache.test.ts +22 −0`; Approve then "Add to queue" adds the "Approved" and
  "In merge queue" chips and removes `#485` from the list on the next load.
- Still with it: opening `#482` (your own) shows "+ Add reviewer" in the Reviewers card;
  typing a few letters narrows the four people and a click adds a "requested" chip. On a
  nit, "Copy prompt" turns into "Prompt copied ✓" and the clipboard holds the prompt.
- Without it: the four sections fill from `gh` and Linear, and opening a real pull request
  shows its description, diff and a generated guide. After Copilot reviews a listed pull
  request, within a minute its row shows "Copilot reviewed" and a notification appears.
- With a `DEMO` file in `mods/docker`: the sidebar shows "Docker 4 of 6 running" with six
  rows; the square on `api` makes it "3 of 6 running" and turns the button into a triangle.
  Without it: the rows match `docker ps -a`, and a container stopped from a terminal
  changes its row within 5 seconds.
