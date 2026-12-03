// Made-up data for demo mode (a file named DEMO in this folder turns it on).
// createDemo() has the same shape as `live` in main.js and never touches the network:
// approving, commenting, requesting changes, asking for a review and merging only change
// this in-memory copy.
// Every pull request shares one sample diff and one sample guide.
import { ago } from "./util.js";

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60000).toISOString();
const REPO = "https://github.com/northwind/orbit";

const PRS = [
  { number: 482, mine: true, title: "Retry webhook deliveries with exponential backoff", author: "you", minutes: 25, branch: "you/feat/webhook-backoff", issue: "ORB-209" },
  { number: 479, mine: true, title: "Add per-tenant rate limits to the public API", author: "you", minutes: 190, branch: "you/feat/tenant-rate-limits", issue: "ORB-203" },
  { number: 471, mine: true, draft: true, title: "Migrate the session store to a Redis cluster", author: "you", minutes: 2900, branch: "you/exp/redis-cluster", issue: "ORB-176" },
  { number: 485, title: "Cache carrier quotes for 60 seconds", author: "priya-n", minutes: 12, branch: "priya/feat/quote-cache", issue: "ORB-214" },
  { number: 480, title: "Fix timezone drift in the delivery ETA", author: "tomasz-w", minutes: 300, branch: "tomasz/fix/eta-timezone", issue: "ORB-198" },
  { number: 476, title: "Drop the legacy v1 tracking endpoints", author: "aiko-m", minutes: 1500, branch: "aiko/feat/drop-v1-tracking", issue: "ORB-187" },
];

const PEOPLE = [
  { login: "aiko-m", name: "Aiko Mori" },
  { login: "priya-n", name: "Priya Nair" },
  { login: "sam-okafor", name: "Sam Okafor" },
  { login: "tomasz-w", name: "Tomasz Wolski" },
  { login: "you", name: "You" },
];

const ISSUES = [
  { id: "ORB-214", title: "Carrier quotes are slow at checkout", state: "In Review", priority: "High", minutes: 12 },
  { id: "ORB-209", title: "Webhook deliveries are dropped when the receiver returns 5xx", state: "In Progress", priority: "Urgent", minutes: 25 },
  { id: "ORB-203", title: "Rate limit the public API per tenant", state: "In Progress", priority: "Medium", minutes: 190 },
  { id: "ORB-198", title: "ETA shows the wrong day for late-night orders", state: "Todo", priority: "High", minutes: 1500 },
  { id: "ORB-187", title: "Remove the v1 tracking endpoints", state: "Backlog", priority: "Low", minutes: 5800 },
  { id: "ORB-176", title: "Move sessions off the single Redis node", state: "Backlog", priority: "Medium", minutes: 8700 },
];

const PR_BODY = (pr) => `## What

${pr.title}. Closes ${pr.issue}.

## Why

Checkout asks every carrier for a quote on each page load. Quotes change at most once a
minute, so the same answer was being fetched many times over.

## Testing

- Unit tests for the new code path
- Checked on staging with three carriers

| Before | After |
|---|---|
| 1.8 s p95 | 0.3 s p95 |
`;

const ISSUE_BODY = (issue) => `**Reported by support.** ${issue.title}.

### Steps

1. Add two parcels to the basket
2. Open checkout
3. Watch the shipping options load

### Expected

Shipping options appear in under half a second.

### Notes

- Affects every carrier, most visible with three or more
- Linked pull request: northwind/orbit#485
`;

const DIFF = `diff --git a/src/quotes/cache.ts b/src/quotes/cache.ts
new file mode 100644
--- /dev/null
+++ b/src/quotes/cache.ts
@@ -0,0 +1,27 @@
+import type { Quote } from "./types";
+
+const TTL_MS = 60_000;
+
+interface Entry {
+  quote: Quote;
+  storedAt: number;
+}
+
+/** Remembers the last quote per carrier and route for one minute, so checkout does not ask every carrier again on each page load. */
+export class QuoteCache {
+  private entries = new Map<string, Entry>();
+
+  get(key: string, now = Date.now()): Quote | undefined {
+    const entry = this.entries.get(key);
+    if (entry === undefined) return undefined;
+    if (now - entry.storedAt > TTL_MS) {
+      this.entries.delete(key);
+      return undefined;
+    }
+    return entry.quote;
+  }
+
+  set(key: string, quote: Quote, now = Date.now()): void {
+    this.entries.set(key, { quote, storedAt: now });
+  }
+}
diff --git a/src/quotes/service.ts b/src/quotes/service.ts
--- a/src/quotes/service.ts
+++ b/src/quotes/service.ts
@@ -1,5 +1,8 @@
 import { carriers } from "../carriers";
+import { QuoteCache } from "./cache";
 import type { Quote, Route } from "./types";
+
+const cache = new QuoteCache();
 
 export async function quotesFor(route: Route): Promise<Quote[]> {
   return Promise.all(carriers.map((carrier) => quoteFrom(carrier, route)));
@@ -12,6 +15,11 @@ export async function quotesFor(route: Route): Promise<Quote[]> {
 async function quoteFrom(carrier: Carrier, route: Route): Promise<Quote> {
-  const response = await carrier.client.quote(route);
-  return toQuote(carrier, response);
+  const key = carrier.id + ":" + route.from + ":" + route.to;
+  const cached = cache.get(key);
+  if (cached) return cached;
+  const response = await carrier.client.quote(route);
+  const quote = toQuote(carrier, response);
+  cache.set(key, quote);
+  return quote;
 }
diff --git a/test/quotes/cache.test.ts b/test/quotes/cache.test.ts
new file mode 100644
--- /dev/null
+++ b/test/quotes/cache.test.ts
@@ -0,0 +1,22 @@
+import { describe, expect, it } from "vitest";
+import { QuoteCache } from "../../src/quotes/cache";
+
+const quote = { carrier: "swift", price: 499, days: 2 };
+
+describe("QuoteCache", () => {
+  it("returns a stored quote within a minute", () => {
+    const cache = new QuoteCache();
+    cache.set("swift:AMS:LIS", quote, 0);
+    expect(cache.get("swift:AMS:LIS", 59_000)).toEqual(quote);
+  });
+
+  it("forgets a quote after a minute", () => {
+    const cache = new QuoteCache();
+    cache.set("swift:AMS:LIS", quote, 0);
+    expect(cache.get("swift:AMS:LIS", 61_000)).toBeUndefined();
+  });
+
+  it("keeps routes apart", () => {
+    expect(new QuoteCache().get("swift:AMS:OPO")).toBeUndefined();
+  });
+});
`;

const GUIDE = {
  headSha: "demo",
  summary: "Carrier quotes are now remembered for 60 seconds per carrier and route, so checkout stops asking every carrier on every page load. A small in-memory `QuoteCache` does the remembering and `quoteFrom` consults it before calling the carrier.",
  sections: [
    {
      title: "The cache itself",
      why: "The new piece: a map from carrier and route to the last quote, with a one minute lifetime checked on read.",
      look_for: "Expired entries are deleted on read only, so a route that is never asked for again stays in memory. Check that the expiry comparison is the right way round at exactly 60 seconds.",
      files: ["src/quotes/cache.ts"],
    },
    {
      title: "Using it when quoting",
      why: "`quoteFrom` now returns the cached quote when there is one and stores the fresh one otherwise. This is the behaviour change customers see.",
      look_for: "The key is carrier, origin and destination only. Parcel weight and size are not in it, so two baskets on the same route would share a price. Also check that a failed carrier call is not cached.",
      files: ["src/quotes/service.ts"],
    },
    {
      title: "Tests",
      why: "Covers a hit inside the minute, a miss after it, and that routes do not collide.",
      look_for: "There is no test for `quoteFrom` itself, so the cache key is untested.",
      files: ["test/quotes/cache.test.ts"],
    },
  ],
  nits: [
    { path: "src/quotes/service.ts", line: 18, comment: "The cache key leaves out the parcel weight, so a heavier basket on the same route gets the lighter basket's price for up to a minute." },
    { path: "src/quotes/cache.ts", line: 3, comment: "`TTL_MS` could be a constructor argument, which would also let the tests avoid passing `now` by hand." },
    { path: "test/quotes/cache.test.ts", line: 19, comment: "\"keeps routes apart\" never stores anything, so it would pass even if every route shared one entry." },
  ],
};

export function createDemo() {
  // What the person did in this session, per pull request number.
  const done = new Map();
  const state = (pr) => { if (!done.has(pr.number)) done.set(pr.number, { approved: false, changes: false, queued: false, comments: [], asked: [] }); return done.get(pr.number); };
  const prOf = (item) => PRS.find((pr) => `#${pr.number}` === item.tag);

  const prRow = (pr, reviewable) => ({
    kind: "pr", reviewable, key: `${REPO}/pull/${pr.number}`, url: `${REPO}/pull/${pr.number}`, tag: `#${pr.number}`,
    approved: pr.mine ? !pr.draft && !state(pr).asked.includes("priya-n") : state(pr).approved, title: pr.title, note: pr.draft ? "draft" : "orbit", when: ago(minutesAgo(pr.minutes)),
  });

  return {
    demo: true,
    async searchPrs(filter, reviewable = false) {
      if (filter.includes("reviewed-by")) return [];
      return PRS.filter((pr) => Boolean(pr.mine) !== reviewable && !state(pr).queued).map((pr) => prRow(pr, reviewable));
    },
    async linearIssues() {
      return ISSUES.map((issue) => ({
        kind: "issue", key: issue.id, url: `https://linear.app/northwind/issue/${issue.id}`, tag: issue.id,
        title: issue.title, note: issue.state, when: ago(minutesAgo(issue.minutes)),
      }));
    },
    async prDetail(item) {
      const pr = prOf(item), mine = state(pr);
      return {
        title: pr.title,
        headSha: "demo",
        merge: { open: !pr.draft, queue: true, inQueue: mine.queued, auto: false, method: "squash", ready: true },
        open: true, base: "main", behind: pr.number === 479 && !mine.updated ? 4 : 0,
        author: pr.author,
        reviewers: [
          ...mine.asked.map((name) => ({ name, state: "requested" })),
          ...(pr.mine ? (pr.draft || mine.asked.includes("priya-n") ? [] : [{ name: "priya-n", state: "approved" }])
            : [{ name: "you", state: mine.changes ? "changes requested" : mine.approved ? "approved" : "requested" }]),
        ],
        facts: [
          pr.draft ? "Draft" : "Open",
          mine.queued ? "In merge queue" : null,
          mine.changes ? "Changes requested" : mine.approved || pr.mine ? "Approved" : "Review required",
          "14 checks passed",
          "+59 −2 in 3 files",
          `${pr.branch} → main`,
          `by ${pr.author}`,
        ].filter(Boolean),
        body: PR_BODY(pr),
        comments: [
          { author: "review-bot", at: minutesAgo(pr.minutes + 4), body: "No issues found in **3 files**." },
          { author: "tomasz-w", at: minutesAgo(pr.minutes + 2), body: "Does the cache key need the parcel weight? Two baskets on the same route can price differently." },
          ...mine.comments,
        ],
      };
    },
    async issueDetail(item) {
      const issue = ISSUES.find((candidate) => candidate.id === item.key);
      return {
        title: issue.title,
        facts: [issue.state, issue.priority, "Checkout speed", "performance", "assigned to you"],
        body: ISSUE_BODY(issue),
        comments: [
          { author: "Priya N", at: minutesAgo(issue.minutes + 90), body: "Most of the time goes to asking each carrier again. A short cache should cover it." },
          { author: "Aiko M", at: minutesAgo(issue.minutes + 30), body: "Agreed. One minute is fine, carriers only reprice hourly." },
        ],
      };
    },
    async prDiff() { return DIFF; },
    async prGuide() { return GUIDE; },
    async reviewerCandidates() { return PEOPLE; },
    async copilotReviews() { return {}; },
    async requestReviewer(item, login) { state(prOf(item)).asked.push(login); },
    async review(item, kind, body) {
      const mine = state(prOf(item));
      if (kind === "approve") { mine.approved = true; mine.changes = false; }
      if (kind === "changes") { mine.changes = true; mine.approved = false; }
      if (body) mine.comments.push({ author: "you", at: new Date().toISOString(), body });
    },
    async merge(item) { state(prOf(item)).queued = true; },
    async updateBranch(item) { state(prOf(item)).updated = true; },
    openUrl() {},
  };
}
