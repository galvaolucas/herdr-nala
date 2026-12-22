# Nala the cat

A layout for the [Herdr](https://herdr.dev) desktop app, dressed after Nala, a calico cat.
It is Herdr's default window plus:

- **A Work panel** with your open GitHub pull requests, the ones waiting for your review and
  your open Linear issues. Approved pull requests and those in the merge queue
  are marked in the list. Read a pull request, its diff and a review guide with nits written
  by Claude; request a reviewer, update the branch, comment, request changes, approve, merge
  or queue it, without leaving the terminal window.
- **A Standup board**: a Standup button in the tab bar swaps the terminals and the side
  panel for a Jira-style board of your Linear team: Todo, In Progress, In Review and Done
  columns, one swimlane per person, blocked and quiet issues flagged. Nala shuffles who
  speaks first, each turn gets a two-minute timer, and the other lanes fold while someone
  talks. Click Standup again (or any tab) to get the terminals back.
- **Copilot review alerts**: a notification and a mark on the row when Copilot publishes a
  review on any listed pull request.
- **A Docker section** in the sidebar: every container on the machine, with a button to stop
  or start each. Click a container to read its logs in a **Logs** tab of the side panel.
- **Nala**: when you have been away for 5 minutes she comes to sit in the bottom right
  corner, swaying her tail; her face hops wherever an
  agent is working, and the window wears her colors (near-black, orange and cream).

![Nala the cat](preview.png)

![Nala and the working mark](preview-nala.png)

![Docker section](preview-docker.png)

The pictures show demo data, not a real repository or machine.

## Install

**With an agent.** In a Herdr terminal, ask your coding agent to add the layout
`herdr.dev/layouts/galvaolucas/herdr-nala` (or this repository's URL). Herdr's guide tells it
what to do, and it will tell you first what the mods read, run and reach.

**By hand.**

```sh
git clone https://github.com/galvaolucas/herdr-nala.git
cd herdr-nala
cp layouts/nala-the-cat.json ~/.config/herdr-app/layouts/
cp themes/*.json ~/.config/herdr-app/themes/
cp -R mods/* ~/.config/herdr-app/mods/
herdr-app do layout.switch '{"name":"nala-the-cat"}'
```

Check first that you have no mods of your own named `work`, `work-tabs`, `docker`, `docker-logs`,
`cat`, `nala-agents`, `nala-pane` or `standup`: `cp` would overwrite them. `ctrl-shift-l` switches back to your
previous layout, and deleting the copied files removes this one.

## The glass version

The repository also has a second layout, `nala-glass`: the same window as frosted glass. The
window blurs whatever is behind it, and the sidebar, tab bar, terminal, side panel and status
bar float as separate rounded, translucent pieces with a thin light rim.

```sh
herdr-app do layout.switch '{"name":"nala-glass"}'
```

It uses the same mods, so everything above works the same. The blur needs macOS, Windows or
a Wayland compositor that supports it; elsewhere the see-through parts are plain.

## What it needs

| For | You need |
|---|---|
| Pull requests | the [`gh`](https://cli.github.com) CLI, logged in |
| Review guides | [`jq`](https://jqlang.github.io/jq/) and the `claude` CLI, logged in |
| Linear issues | a personal API key saved in `~/.config/herdr-work/linear-api-key` |
| Standup board | the same Linear key; optionally `~/.config/herdr-work/standup.json` |
| Docker section and Logs tab | the `docker` CLI and a running Docker |
| Nala coming when you are away | macOS (it reads the system idle time) |

Each part works without the others: a missing piece only leaves its own section empty, with a
message saying why.

## Good to know

- **It acts as you.** The Work panel posts reviews, requests reviewers, updates branches and
  merges with your `gh` login. Approve, Update branch, merge and Request changes ask for a
  second click; requesting a reviewer and stopping a container do not.
- **Review guides go to Claude.** Each guide sends that pull request's title, description and
  diff to Claude on your account.
- **Try it without touching anything.** An empty file named `DEMO` in `mods/work/` (and one
  in `mods/docker/`) swaps the real sources for made-up data. Delete it to go live.
- **Pick the standup team.** Without a config the board shows your first Linear team and
  everyone in it. To choose, save `~/.config/herdr-work/standup.json` as
  `{"team": "ENG", "people": ["ada", "grace"]}`: the team key and Linear display names.
  It stays outside the mod folder so names never end up in a commit.
- **Nala comes when you are away.** She appears after 5 minutes without a key, click or
  scroll anywhere on the Mac and leaves at the next one. Set `ALWAYS = true` at the top of
  `mods/cat/main.js` to keep her there all the time. Drag her wherever you like; she stays
  where you drop her.
- **Three mods are frozen copies of Herdr's own** (`work-tabs`, `nala-agents`, `nala-pane`),
  made with Herdr 0.1.18. They do not receive Herdr's later updates.
- `themes/sorbet.json` is a second, optional dark theme: near-black with pastels and a
  lavender gray accent.

## How it is built

[`RECIPE.md`](RECIPE.md) is the full brief: what every part looks like, how it behaves, the
commands it runs, its limits, and how to check a build. It is written so that an agent can
rebuild the layout from scratch.
