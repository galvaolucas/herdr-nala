// Helpers shared by the live panel (main.js) and the demo data (demo.js).

export function ago(iso) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

export function checksSummary(rollup) {
  if (!rollup?.length) return null;
  let failed = 0, pending = 0;
  for (const check of rollup) {
    const result = (check.conclusion || check.state || check.status || "").toUpperCase();
    if (["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED"].includes(result)) failed += 1;
    else if (!["SUCCESS", "NEUTRAL", "SKIPPED"].includes(result)) pending += 1;
  }
  if (failed) return `${failed} of ${rollup.length} checks failing`;
  if (pending) return `${pending} of ${rollup.length} checks running`;
  return `${rollup.length} checks passed`;
}

// Splits `gh pr diff` output into files, each with numbered rows for display.
export function parseDiff(text) {
  const files = [];
  let file = null, old = 0, next = 0;
  for (const line of text.split("\n")) {
    if (line.startsWith("diff --git ")) {
      file = { path: line.replace(/^diff --git a\/.* b\//, ""), add: 0, del: 0, rows: [], binary: false };
      files.push(file);
      continue;
    }
    if (!file) continue;
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line);
    if (hunk) { old = +hunk[1]; next = +hunk[2]; file.rows.push({ kind: "@", text: line }); continue; }
    if (line.startsWith("Binary files ")) { file.binary = true; continue; }
    if (!file.rows.length) continue; // file header lines before the first hunk
    const kind = line[0], body = line.slice(1).replaceAll("\t", "  ") || " ";
    if (kind === "+") { file.add += 1; file.rows.push({ kind, number: next++, text: body }); }
    else if (kind === "-") { file.del += 1; file.rows.push({ kind, number: old++, text: body }); }
    else if (kind === " ") { old += 1; file.rows.push({ kind, number: next++, text: body }); }
  }
  return files;
}

// Splits a Markdown description at its headings: [{ title, text }]. The text before the first
// heading is titled `intro`. Headings inside a code fence are left alone; empty parts are dropped.
export function bodySections(body, intro = "Description") {
  const sections = [{ title: intro, lines: [] }];
  let fenced = false;
  for (const line of (body ?? "").split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const heading = fenced ? null : /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (heading) sections.push({ title: heading[1].replace(/[*_`]/g, ""), lines: [] });
    else sections[sections.length - 1].lines.push(line);
  }
  return sections.map(({ title, lines }) => ({ title, text: lines.join("\n").trim() })).filter((section) => section.text);
}
