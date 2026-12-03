// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Browser twin of the logic in verify_thundermail_dns.py. Both front-ends read
// the same records.json, so the record set, value templates, and provider
// remediation strings live in exactly one place.

const TOKEN = /\{(\w+)\}/g;

// Hostname validation (kept in sync with the same regex in verify_thundermail_dns.py).
const HOSTNAME = /^(?=.{1,253}$)(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))+$/;

// How to word a mismatch, per match_mode (kept in sync with the CLI).
const VERBS = {
  exact: "expected",
  exact_lowest_priority: "expected",
  srv_lowest_priority: "expected (any weight, lowest priority number)",
};

// Wording for the "conflict" status, per match_mode: the record is published, but
// another target at the same name can outrank it. The SRV text mirrors
// thunderbird-accounts#1163; the MX one is issue #35. (In sync with the CLI.)
const CONFLICT = {
  srv_lowest_priority:
    "conflicts: another target here has an equal or lower priority " +
    "number — give the Thundermail target the lowest number " +
    "(any weight is fine)",
  exact_lowest_priority:
    "conflicts: another mail server here has an equal or lower " +
    "priority number, so mail can go there instead. Remove that " +
    "MX record, or give it a higher number than the Thundermail one",
};

// Wording for the "nokey" status (in sync with the CLI): the DKIM CNAME is right,
// but its target, on Thundermail's side, has no DKIM key, so mail is not signed.
const NOKEY =
  "the CNAME is correct, but Thundermail has no DKIM key at its target, so " +
  "your DNS needs no change. Make sure that the domain is added to your " +
  "Thundermail account, or contact Thundermail support";

// The same relaxation, as a suffix for the "Expected" column of the copied
// results table (web-only; the CLI has no clipboard).
const MATCH_NOTES = { exact: "", exact_lowest_priority: "", srv_lowest_priority: " (any weight, lowest priority number)" };

const MAX_VALUE = 300; // cap displayed answer length to avoid DOM bloat
const cap = (s) => (s.length <= MAX_VALUE ? s : s.slice(0, MAX_VALUE) + "…");

// Numeric DNS type codes, to keep only answers of the requested type (a DoH
// response can also carry CNAMEs from a resolution chain).
const TYPE_NUM = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, SRV: 33 };

const RESOLVERS = {
  cloudflare: {
    label: "Cloudflare (1.1.1.1)",
    url: (name, type) =>
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
    headers: { accept: "application/dns-json" },
  },
  google: {
    label: "Google (8.8.8.8)",
    url: (name, type) =>
      `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
    headers: {},
  },
};

// --- shared interpretation of records.json (mirrors the Python helpers) -------

function labelOf(rec) {
  return rec.label ?? rec.host;
}

// Record needs (issue #28), most important first. A record without "need" is
// required. (Kept in sync with the CLI.)
const NEEDS = ["required", "recommended", "optional"];

function needOf(rec) {
  return rec.need ?? "required";
}

// The record label, with "(recommended)" or "(optional)" after it. Required
// records get no tag. Kept in sync with tagged_label() in the CLI.
function taggedLabel(rec) {
  const need = needOf(rec);
  return need === "required" ? labelOf(rec) : `${labelOf(rec)} (${need})`;
}

// The Result line: counts, the failures per need, and whether the required
// records pass. Kept in sync with result_summary() in the CLI.
function resultSummary(passed, failedNeeds) {
  let text = `Result: ${passed} passed, ${failedNeeds.length} failed`;
  if (!failedNeeds.length) return text + ".";
  const counts = NEEDS.filter((n) => failedNeeds.includes(n))
    .map((n) => `${failedNeeds.filter((f) => f === n).length} ${n}`);
  text += ` (${counts.join(", ")}).`;
  if (!failedNeeds.includes("required")) text += " All required records pass.";
  return text;
}

function resolveRecord(rec, domain) {
  const host = rec.host;
  const ctx = {};
  for (const [k, v] of Object.entries(rec)) {
    ctx[k] = typeof v === "string" ? v.replaceAll("{domain}", domain) : v;
  }
  ctx.domain = domain;
  ctx.qname = host === "@" ? domain : `${host}.${domain}`;
  ctx.fqdn = host === "@" ? `${domain}.` : `${host}.${domain}.`;
  // Relative host label, empty at the apex — for panels (e.g. Cosmotown) whose
  // Host field is left blank for the root domain rather than written as "@".
  ctx.subhost = host === "@" ? "" : host;
  // SRV panels (e.g. GoDaddy) that split the "_service._protocol" label into
  // separate Service/Protocol fields, leaving Name as whatever remains ("@" at
  // the apex, which is where all our SRV records live). Only meaningful for SRV.
  const labels = host.split(".");
  ctx.service = labels[0];
  ctx.protocol = labels[1] ?? "";
  ctx.srvhost = labels.slice(2).join(".") || "@";
  // Like srvhost but blank (not "@") at the apex — for Hover's SRV form, whose
  // optional Subdomain field is left empty for the root domain.
  ctx.srvsubhost = labels.slice(2).join(".");
  // Service/protocol WITHOUT the leading underscore — for Plesk-based panels
  // (METANET), whose Service-Name/Protokoll fields are documented as taking the
  // bare name ("Beispiel: SIP (ohne Unterstrich)"): "imaps"/"tcp", not "_imaps"/"_tcp".
  ctx.bareservice = ctx.service.replace(/^_+/, "");
  ctx.bareprotocol = ctx.protocol.replace(/^_+/, "");
  return ctx;
}

function interpolate(template, ctx) {
  return template.replace(TOKEN, (_, k) => String(ctx[k]));
}

function valueOf(ctx, cfg, key) {
  return interpolate(cfg.value_templates[ctx.type][key], ctx);
}

// [priority, "port target"] from an SRV record string: the number the relational
// check compares, and the identity of the service endpoint. null unless the string is
// four space-separated fields with a numeric priority, so a malformed record can never
// match. "[0-9]" rather than "\d" to stay identical to the Python twin, whose "\d"
// would also match non-ASCII digits.
function srvParts(record) {
  const parts = record.trim().split(/\s+/);
  if (parts.length !== 4 || !/^[0-9]+$/.test(parts[0])) return null;
  return [Number(parts[0]), `${parts[2]} ${parts[3]}`];
}

// [priority, target] from an MX record string, or null unless it is two
// space-separated fields with a numeric priority. "[0-9]" for the same reason as
// srvParts(). Kept in sync with mx_parts() in verify_thundermail_dns.py.
function mxParts(record) {
  const parts = record.trim().split(/\s+/);
  if (parts.length !== 2 || !/^[0-9]+$/.test(parts[0])) return null;
  return [Number(parts[0]), parts[1]];
}

// True when some other endpoint than `key` has a priority number equal to or lower
// than our best (lowest) copy. Kept in sync with outranked() in the CLI.
function outranked(parsed, key) {
  const best = Math.min(...parsed.filter(([, k]) => k === key).map(([prio]) => prio));
  return parsed.some(([prio, k]) => k !== key && prio <= best);
}

// Status of `expected` against every answer at its name: "ok", "missing", or (MX
// and SRV) "conflict".
//
// mode "exact" (MX/CNAME) requires a whole-record equality so a target with extra
// labels appended (e.g. a missing trailing dot turning "mail.thundermail.com" into
// "mail.thundermail.com.example.com") fails; mode "contains" (TXT) keeps the substring
// test the prefix fragments (MTA-STS/TLSRPT/DMARC) rely on.
//
// mode "exact_lowest_priority" (MX, issue #35) is "exact" plus a conflict test:
// senders try the lowest priority number first, so another mail server at an equal or
// lower number than ours (a leftover "1 aspmx.l.google.com") takes the mail even
// though our record is there. Copies of our own target at other priorities are not
// competitors, and unparseable answers are ignored for the comparison.
//
// mode "srv_lowest_priority" (SRV) is the relational rule from
// thunderbird-accounts#1163: port and target must match exactly, the weight is not
// compared (it only splits load between competing targets at the same priority, and we
// publish a single target — plus Plesk/METANET offers only a fixed dropdown of
// weights), and the priority is judged against the other answers instead of against
// our published number: our target must carry a strictly LOWER priority number than
// any other target at that name. So a working setup at priority 10 passes, while our
// record tied with or out-ranked by someone else's is a "conflict" — it is published
// but may not win. Unparseable answers are ignored for that comparison (they can't be
// ranked), but never match. Case-insensitive; kept in sync with the CLI.
function checkAnswers(expected, answers, mode) {
  const exp = expected.toLowerCase();
  if (mode === "exact") {
    return answers.some((a) => a.toLowerCase() === exp) ? "ok" : "missing";
  }
  if (mode === "exact_lowest_priority") {
    const want = mxParts(exp);
    if (want === null || !answers.some((a) => a.toLowerCase() === exp)) return "missing";
    const parsed = answers.map((a) => mxParts(a.toLowerCase())).filter((p) => p !== null);
    return outranked(parsed, want[1]) ? "conflict" : "ok";
  }
  if (mode === "srv_lowest_priority") {
    const want = srvParts(exp);
    if (want === null) return "missing";
    const parsed = answers.map((a) => srvParts(a.toLowerCase())).filter((p) => p !== null);
    if (!parsed.some(([, key]) => key === want[1])) return "missing";
    return outranked(parsed, want[1]) ? "conflict" : "ok";
  }
  return answers.some((a) => a.toLowerCase().includes(exp)) ? "ok" : "missing";
}

// Status after following a correct DKIM CNAME to its target: "nokey" when the
// target's TXT answers carry no `want` (v=DKIM1), else `status` unchanged. `keys` is
// null when the lookup could not tell, and then the record keeps its status.
// Kept in sync with key_status() in verify_thundermail_dns.py.
function keyStatus(status, keys, want) {
  if (status !== "ok" || keys === null) return status;
  const w = want.toLowerCase();
  return keys.some((k) => k.toLowerCase().includes(w)) ? "ok" : "nokey";
}

// The FAIL line's explanation: what we wanted, or why what's there conflicts.
// Kept in sync with failure_text() in verify_thundermail_dns.py.
function failureText(mode, status, expected) {
  if (status === "nokey") return NOKEY;
  if (status === "conflict") return CONFLICT[mode];
  return `${VERBS[mode] ?? "expected to contain"}: ${expected}`;
}

function renderFix(cfg, provider, ctx) {
  // Long form: header + labelled fields for a single record.
  const block = cfg.providers[provider][ctx.type];
  const width = Math.max(...block.fields.map(([lbl]) => lbl.length)) + 1;
  const lines = [block.header];
  for (const [lbl, tpl] of block.fields) {
    lines.push(`    ${(lbl + ":").padEnd(width)} ${interpolate(tpl, ctx)}`);
  }
  return lines;
}

// A TXT value as BIND character-strings: double-quoted, with backslash and quote
// escaped, split into 255-character pieces (the most one string can hold). Our
// values are ASCII (the domain passed the hostname regex), so characters are bytes.
// Kept in sync with bind_quote() in verify_thundermail_dns.py.
function bindQuote(s) {
  const chunks = [];
  for (let i = 0; i < s.length; i += 255) chunks.push(s.slice(i, i + 255));
  if (!chunks.length) chunks.push("");
  return chunks.map((c) => `"${c.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(" ");
}

// A BIND zone file fragment (no SOA/NS) holding `records`, built from the `bind`
// block of records.json (issue #23). `failedOnly` swaps the duplicate-record warning
// for a note that this is only the failed subset. Kept in sync with bind_zone() in
// verify_thundermail_dns.py: both must return byte-identical text.
function bindZone(cfg, domain, records, failedOnly = false) {
  const bind = cfg.bind;
  const notes = { domain, count: records.length };
  const lines = bind.header.map((line) => interpolate(line, notes));
  for (const line of failedOnly ? bind.failed_note : bind.all_note) {
    lines.push(interpolate(line, notes));
  }
  // No $TTL: the importing zone's default TTL applies.
  lines.push("", `$ORIGIN ${domain}.`);
  const rows = records.map((rec) => {
    const ctx = resolveRecord(rec, domain);
    ctx.match = valueOf(ctx, cfg, "match");
    ctx.value = valueOf(ctx, cfg, "value");
    let rdata = interpolate(bind.rdata[rec.type], ctx);
    if (bind.quoted.includes(rec.type)) rdata = bindQuote(rdata);
    return [rec.host, rec.type, rdata];
  });
  const width = Math.max(0, ...rows.map(([host]) => host.length));
  for (const [host, rtype, rdata] of rows) {
    lines.push(`${host.padEnd(width)}  IN ${rtype.padEnd(5)} ${rdata}`);
  }
  return lines.join("\n") + "\n";
}

// Failing records grouped by type, in record order — the shape both the compact
// on-screen tables and the copied Markdown tables are built from.
function groupByType(ctxs) {
  const groups = new Map();
  for (const ctx of ctxs) {
    if (!groups.has(ctx.type)) groups.set(ctx.type, []);
    groups.get(ctx.type).push(ctx);
  }
  return groups;
}

// Compact form: provider header, then a table with one column per field and one
// row per failing record of the same type. Built from DOM nodes (textContent
// only) so it stays within the CSP — no innerHTML.
function fixTable(cfg, provider, rtype, ctxs) {
  const block = cfg.providers[provider][rtype];
  const wrap = el("div", "fix");
  wrap.appendChild(el("p", "fixhdr", block.header));
  const table = el("table", "fixtable");
  const htr = el("tr");
  for (const [lbl] of block.fields) htr.appendChild(el("th", null, lbl));
  table.appendChild(el("thead", null)).appendChild(htr);
  const tbody = el("tbody");
  for (const ctx of ctxs) {
    const tr = el("tr");
    for (const [lbl, tpl] of block.fields) tr.appendChild(fixCell(lbl, interpolate(tpl, ctx)));
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  wrap.appendChild(table);
  return wrap;
}

// What actually belongs in the panel's field. A field template may append an
// inline hint after a run of spaces (namecheap's CNAME `Value` carries
// "(no trailing dot)"), which is guidance for the reader — useful on screen and in
// the CLI, but it must never ride along into the panel on a paste. So: the
// clipboard gets everything up to the first run of two-plus spaces. Every real
// value (SRV "0 0 443 host", SPF, …) is single-spaced, so nothing else is touched.
const copyValue = (s) => s.split(/\s{2,}/)[0];

// One table cell: the value, plus a "⧉" button that copies just that value
// (issue #17). Entering these records is a field-by-field job with the provider's
// panel open in the next tab, which is what the section-level "Copy fix
// instructions" (whole block, as Markdown, for email/issues) doesn't serve.
// A blank value — the apex host on bunny/cosmotown/ovh/porkbun/metanet-plesk —
// says "(leave blank)" so an empty cell reads as deliberate rather than as a bug,
// and gets no button: there is nothing to paste, and offering a copy of "" would
// only ever look like it failed.
function fixCell(label, value) {
  const td = el("td");
  const copy = copyValue(value);
  td.appendChild(el("span", copy ? "cellval" : "cellval blank", copy || "(leave blank)"));
  if (value !== copy) td.appendChild(el("span", "cellhint", value.slice(copy.length).trim()));
  if (copy) {
    td.appendChild(copyButton("⧉", copy,
      { cls: "cell", ok: "✓", fail: "✗", aria: `Copy ${label}: ${copy}` }));
  }
  return td;
}

// --- DNS provider detection (issue #31; mirrors dns_provider.py) --------------
// The nameserver -> provider map lives in nameservers.json, not records.json,
// which stays Thundermail-specific. These four functions must stay identical to
// their Python twins: tests/test_parity.py compares the results.

// The names to try for NS records, most specific first, stopping above the TLD:
// mail.example.com -> [mail.example.com, example.com].
function zoneCandidates(domain) {
  const labels = domain.toLowerCase().replace(/\.$/, "").split(".");
  const out = [];
  for (let i = 0; i < labels.length - 1; i++) out.push(labels.slice(i).join("."));
  return out;
}

// One DNS label against one suffix label; a single "*" matches any run.
function labelMatches(label, pattern) {
  const star = pattern.indexOf("*");
  if (star === -1) return label === pattern;
  const head = pattern.slice(0, star);
  const tail = pattern.slice(star + 1);
  return label.length >= head.length + tail.length &&
    label.startsWith(head) && label.endsWith(tail);
}

// The first table entry with a suffix that matches the END of `host`, label by
// label, or null. Label-aligned, so "ovh.net" never matches "xovh.net".
function matchNameserver(host, table) {
  const labels = host.toLowerCase().replace(/\.$/, "").split(".");
  for (const entry of table) {
    for (const suffix of entry.suffixes) {
      const pats = suffix.split(".");
      if (pats.length <= labels.length &&
          pats.every((p, i) => labelMatches(labels[labels.length - pats.length + i], p))) {
        return entry;
      }
    }
  }
  return null;
}

// Every nameserver (sorted) with its provider key or null, the distinct providers
// in first-seen order, and whether any nameserver was unknown.
function detectProvider(hosts, table) {
  const nameservers = [];
  const providers = [];
  const seen = new Set();
  for (const host of [...hosts].sort()) {
    const entry = matchNameserver(host, table);
    nameservers.push({ host, key: entry ? entry.key : null });
    if (entry && !seen.has(entry.key)) {
      seen.add(entry.key);
      providers.push({ key: entry.key, name: entry.name, fixes: entry.fixes ?? null });
    }
  }
  return { nameservers, providers, unknown: nameservers.some((ns) => ns.key === null) };
}

// The records.json provider block to show: only when all the nameservers belong
// to ONE known provider that has a block.
function fixesFor(result) {
  const provs = result.providers;
  return provs.length === 1 && !result.unknown ? provs[0].fixes : null;
}

// Why fixesFor() returned null: the reason shown when the page falls back to
// the generic fix steps.
function fallbackReason(result) {
  const provs = result.providers;
  if (!result.nameservers.length) return "no NS records found";
  if (!provs.length) return "the nameservers are not in nameservers.json";
  if (provs.length > 1 || result.unknown) return "the nameservers belong to more than one provider";
  return `there are no fix steps for ${provs[0].name} yet`;
}

// Where to request fix steps for a provider we do not know.
const ISSUE_URL = "https://github.com/thunderbird/dns-scripts/issues/new";
const HOWTO_URL = "https://github.com/thunderbird/dns-scripts/blob/main/ADDING_A_PROVIDER.md";

// True when it is worth asking for a new provider: the nameservers are not in
// nameservers.json, or they all belong to one provider without fix steps. Not for
// a mix of providers (a provider move), and not when no NS records were found.
function wantsIssue(result) {
  const provs = result.providers;
  if (!result.nameservers.length || fixesFor(result)) return false;
  return !provs.length || (provs.length === 1 && !result.unknown);
}

// Title and body for the pre-filled "request this provider" issue. It never
// contains the domain: GitHub issues are public.
function issueText(result) {
  const provs = result.providers;
  const name = provs.length ? provs[0].name : result.nameservers[0].host;
  const hosts = result.nameservers.map((ns) => `- ${ns.host}`).join("\n");
  const body = `Nameservers:\n${hosts}\n\n` +
    "Please add fix steps for this DNS provider. If you can, attach screenshots " +
    "of the add-record form for MX, SRV, TXT and CNAME. See " +
    `${HOWTO_URL}\n\n` +
    "Do not write your domain name here: GitHub issues are public.";
  return { title: `DNS provider request: ${name}`, body };
}

// --- DNS query (the one genuinely platform-specific piece: DoH here) ----------

async function query(resolver, name, type) {
  const r = RESOLVERS[resolver];
  const resp = await fetch(r.url(name, type), { headers: r.headers });
  if (!resp.ok) throw new Error(`DoH HTTP ${resp.status}`);
  const data = await resp.json();
  const answers = data.Answer || [];
  return answers
    .filter((a) => a.type === TYPE_NUM[type])
    .map((a) => a.data.replace(/^"+|"+$/g, "").replace(/\.$/, ""));
}

// TXT answers at a DKIM target: [] for a definite NXDOMAIN or empty answer, null
// when the lookup failed and so cannot tell (SERVFAIL, HTTP or network error).
async function keyQuery(resolver, name) {
  try {
    const r = RESOLVERS[resolver];
    const resp = await fetch(r.url(name, "TXT"), { headers: r.headers });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (data.Status !== 0 && data.Status !== 3) return null;
    return (data.Answer || []).filter((a) => a.type === TYPE_NUM.TXT).map((a) => String(a.data));
  } catch {
    return null;
  }
}

// NS hostnames AT `name` (not via a CNAME), or null if there are none.
async function nsLookup(resolver, name) {
  const r = RESOLVERS[resolver];
  const resp = await fetch(r.url(name, "NS"), { headers: r.headers });
  if (!resp.ok) throw new Error(`DoH HTTP ${resp.status}`);
  const data = await resp.json();
  const owner = (a) => String(a.name).toLowerCase().replace(/\.$/, "");
  const hosts = (data.Answer || [])
    .filter((a) => a.type === TYPE_NUM.NS && owner(a) === name)
    .map((a) => String(a.data).toLowerCase().replace(/\.$/, ""));
  return hosts.length ? hosts : null;
}

// [zone, result] for `domain`: walk up from the domain until a name has NS records.
async function detect(resolver, domain) {
  for (const name of zoneCandidates(domain)) {
    const hosts = await nsLookup(resolver, name);
    if (hosts) return [name, detectProvider(hosts, NS_TABLE)];
  }
  return [null, detectProvider([], NS_TABLE)];
}

// The one-line provider summary shown above the results and in "Copy results".
function providerLine(result) {
  const summary = `DNS provider: ${providerSummary(result)}`;
  if (!result.nameservers.length) return summary;
  const hosts = result.nameservers.map((ns) => clean(ns.host)).join(", ");
  return `${summary} (nameservers: ${hosts})`;
}

// --- provider.html (issue #32): quick provider lookup, no Thundermail check ---
// Pure builders, kept here (not in provider.js) so the copy harness can test them.

// The headline: "Namecheap", "Namecheap + GoDaddy", "Namecheap + unknown", "unknown".
function providerSummary(result) {
  if (!result.nameservers.length) return "unknown (no NS records found)";
  let names = result.providers.map((p) => p.name).join(" + ") || "unknown";
  if (result.providers.length && result.unknown) names += " + unknown";
  return names;
}

// Provider name per nameserver, "(unknown)" if it matched nothing.
function nameserverRows(result) {
  const names = Object.fromEntries(result.providers.map((p) => [p.key, p.name]));
  return result.nameservers.map((ns) => [ns.host, ns.key ? names[ns.key] : "(unknown)"]);
}

// "Copy result" text. fixUrl is the full-check link (or "" if there are no fix steps
// for the provider); url is the bookmarkable link to this lookup.
function providerMarkdown(domain, zone, result, fixUrl, url) {
  const out = [`**DNS provider — ${domain}**`, "", `DNS provider: ${providerSummary(result)}`];
  if (zone && zone !== domain) out.push(`Zone: ${zone}`);
  const rows = nameserverRows(result);
  if (rows.length) {
    out.push("", mdRow(["Nameserver", "Provider"]), mdRow(["---", "---"]));
    for (const [host, name] of rows) out.push(mdRow([mdCell(host), mdCell(name)]));
  }
  out.push("");
  if (fixUrl) out.push(`Check the Thundermail records with fix steps: ${fixUrl}`);
  out.push(`Re-check: ${url}`);
  return out.join("\n");
}

// --- UI -----------------------------------------------------------------------

const $ = (id) => document.getElementById(id);
let CFG = null;
let NS_TABLE = []; // nameservers.json; empty if it fails to load (detection then finds nothing)
const BIND = "bind"; // the "Show fixes for" value that selects the BIND export

async function loadConfig() {
  const resp = await fetch("records.json");
  CFG = await resp.json();
  try {
    NS_TABLE = (await (await fetch("nameservers.json")).json()).providers;
  } catch {
    NS_TABLE = []; // provider detection is a convenience; the check still works
  }
  const sel = $("provider");
  for (const name of Object.keys(CFG.providers).sort()) {
    const opt = document.createElement("option");
    opt.value = name;
    opt.textContent = name;
    sel.appendChild(opt);
  }
  // Not a provider panel but an export (issue #23): the records as a BIND zone file,
  // for panels that import one and for self-hosted DNS. Kept out of
  // records.json's `providers`, which are all field-by-field panel instructions.
  const opt = document.createElement("option");
  opt.value = BIND;
  opt.textContent = "bind (zone file)";
  sel.appendChild(opt);
}

// --- bookmarkable URL state --------------------------------------------------
// Form state lives in the query string so a link can be bookmarked/shared and
// re-run. Values are only ever assigned to input.value / select.value (never
// innerHTML) and untrusted params are validated against known option sets before
// use, so this adds no XSS surface and needs no CSP/connect-src change.

function applyStateFromUrl() {
  const params = new URLSearchParams(location.search);
  const domain = params.get("domain");
  if (domain) $("domain").value = domain.trim().replace(/\.$/, "");
  const provider = params.get("provider");
  if (provider !== null && (provider === "" || provider === BIND || provider in CFG.providers)) {
    $("provider").value = provider;
  }
  const resolver = params.get("resolver");
  if (resolver && resolver in RESOLVERS) $("resolver").value = resolver;
  const fixformat = params.get("fixformat");
  if (fixformat === "table" || fixformat === "long") $("fixformat").value = fixformat;
  // A shared/bookmarked link that names a domain runs immediately.
  if ($("domain").value) $("form").requestSubmit();
}

// The provider the app picked itself from the nameservers (issue #31), or "".
// It stays out of the URL, so a shared link detects again for its own domain.
function autoProvider() {
  const sel = $("provider");
  return sel.value && sel.dataset.auto === sel.value ? sel.value : "";
}

function stateParams() {
  const params = new URLSearchParams();
  const domain = $("domain").value.trim().replace(/\.$/, "");
  if (domain) params.set("domain", domain);
  if ($("provider").value && !autoProvider()) params.set("provider", $("provider").value);
  // Omit the defaults (cloudflare / table) to keep shared URLs tidy.
  if ($("resolver").value && $("resolver").value !== "cloudflare")
    params.set("resolver", $("resolver").value);
  if ($("fixformat").value && $("fixformat").value !== "table")
    params.set("fixformat", $("fixformat").value);
  return params;
}

function updateUrl() {
  const qs = stateParams().toString();
  history.replaceState(null, "", qs ? `${location.pathname}?${qs}` : location.pathname);
}

// Absolute form of the same bookmarkable link, for pasting into an email or a
// GitHub issue so the recipient can re-run the very same check.
function shareUrl() {
  const qs = stateParams().toString();
  return new URL(qs ? `?${qs}` : ".", location.href).href;
}

// --- paste-ready copy (web-only) ----------------------------------------------
// Results and fix instructions get pasted into support email and GitHub issues,
// so each section offers a button that puts a Markdown version on the clipboard
// (Markdown keeps the tables legible on GitHub and still reads fine as plain
// text in mail). The text is built from the check's own data, never scraped out
// of the DOM, and nothing here needs a CSP change: no inline script, no
// innerHTML. The CLI has neither a clipboard nor a URL, so — like the
// bookmarkable-URL feature — this is deliberately not mirrored in Python.

// DNS answers are attacker-influenced and end up in someone's terminal or
// editor after a paste, so strip control bytes (the web twin of the CLI's
// sanitize()) and keep the same length cap as the on-screen values.
const clean = (s) => cap(String(s).replace(/[\u0000-\u001f\u007f-\u009f]/g, "\uFFFD"));

// A cell can't contain a raw "|" (it would split the Markdown table) or a line
// break — which is flattened to a space before clean() gets to it, so a wrapped
// value stays readable instead of turning into a replacement char. Blank cells
// are spelled out, since an empty one in an email reads as an omission rather
// than as "leave this field empty".
const mdCell = (s) =>
  clean(String(s).replace(/\s*[\r\n]+\s*/g, " ")).replace(/\|/g, "\\|") || "(leave blank)";
const mdRow = (cells) => `| ${cells.join(" | ")} |`;

// Provider blocks we haven't confirmed end-to-end open with an internal caveat
// sentence ("UNVERIFIED — confirm the field labels against your panel."). That's
// a note to us, not to the domain owner we're sending instructions to, so the
// copied text drops that first sentence and keeps the panel navigation after it.
function publicHeader(header) {
  if (!header.startsWith("UNVERIFIED")) return header;
  const cut = header.indexOf(". ");
  return cut === -1 ? header.replace(/^UNVERIFIED\s*—\s*/, "") : header.slice(cut + 2);
}

function resultsMarkdown(domain, resolver, passed, rows, url, providerText = "") {
  const out = [
    `**Thundermail DNS check — ${domain}**`,
    "",
    `${passed} passed, ${rows.length - passed} failed · resolver: ${RESOLVERS[resolver].label}`,
    "",
  ];
  if (providerText) out.push(providerText, "");
  out.push(
    mdRow(["Status", "Record", "Need", "Expected", "Found"]),
    mdRow(["---", "---", "---", "---", "---"]),
  );
  for (const r of rows) {
    // A published-but-out-ranked MX or SRV gets its own status word: "FAIL" would send the
    // reader looking for a missing record instead of a competing one.
    const status = r.ok ? "OK" : r.status === "conflict" ? "**CONFLICT**"
      : r.status === "nokey" ? "**NO KEY**" : "**FAIL**";
    out.push(mdRow([status, r.record, r.need, mdCell(r.expected), mdCell(r.found)]));
  }
  out.push("", `Re-check: ${url}`);
  return out.join("\n");
}

function fixesMarkdown(cfg, provider, domain, failures, format, url) {
  const out = [`**How to fix ${failures.length} record(s) in ${provider} — ${domain}**`, ""];
  if (format === "long") {
    for (const ctx of failures) {
      const block = cfg.providers[provider][ctx.type];
      out.push(`### ${ctx.type} ${ctx.label ?? ctx.host}`, "", publicHeader(block.header), "", "```");
      const width = Math.max(...block.fields.map(([lbl]) => lbl.length)) + 1;
      for (const [lbl, tpl] of block.fields) {
        const v = clean(interpolate(tpl, ctx)) || "(leave blank)";
        out.push(`${(lbl + ":").padEnd(width)} ${v}`);
      }
      out.push("```", "");
    }
  } else {
    for (const [rtype, ctxs] of groupByType(failures)) {
      const block = cfg.providers[provider][rtype];
      out.push(publicHeader(block.header), "");
      out.push(mdRow(block.fields.map(([lbl]) => lbl)));
      out.push(mdRow(block.fields.map(() => "---")));
      for (const ctx of ctxs) {
        out.push(mdRow(block.fields.map(([, tpl]) => mdCell(interpolate(tpl, ctx)))));
      }
      out.push("");
    }
  }
  out.push(`Re-check: ${url}`);
  return out.join("\n");
}

async function writeClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through: the async Clipboard API also rejects when the document
      // isn't focused, and it doesn't exist at all outside a secure context.
    }
  }
  const ta = el("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

// `label` is the resting text; a click swaps in the feedback wording for 2s. The
// section buttons use the default "Copied ✓"/"Copy failed"; per-cell buttons pass
// the compact glyph pair (opts.ok/opts.fail) since that text doesn't fit in a
// table column, plus an extra class for styling and an aria-label — "⧉" on its own
// is not a label. `text` may be a function, for text that depends on the form
// state at click time (the BIND export's "Only failed records" checkbox).
function copyButton(label, text, opts = {}) {
  const btn = el("button", opts.cls ? `copy ${opts.cls}` : "copy", label);
  btn.type = "button";
  if (opts.aria) {
    btn.setAttribute("aria-label", opts.aria);
    btn.title = opts.aria;
  }
  btn.addEventListener("click", async () => {
    const ok = await writeClipboard(typeof text === "function" ? text() : text);
    btn.textContent = ok ? (opts.ok ?? "Copied ✓") : (opts.fail ?? "Copy failed");
    btn.classList.toggle("done", ok);
    setTimeout(() => {
      btn.textContent = label;
      btn.classList.remove("done");
    }, 2000);
  });
  return btn;
}

// Save `text` as a file. A Blob URL on a throwaway <a download> is a navigation,
// not a fetch, so the CSP's connect-src doesn't apply and no CSP change is needed.
function downloadText(filename, text) {
  const a = el("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 0);
}

// The BIND export (issue #23), shown in place of the fix instructions when
// "bind (zone file)" is picked in "Show fixes for": a preview of the zone file plus
// copy and download buttons. All 13 records by default; the checkbox narrows it to
// the failed ones, and with nothing failed the buttons are disabled and a note says
// why.
function bindSection(domain, failedRecords) {
  const wrap = el("div", "fix");
  wrap.appendChild(el("p", "fixhdr",
    "Import this into your DNS provider, or paste it into your zone file:"));
  const box = el("input");
  box.type = "checkbox";
  box.id = "bindfailed";
  const text = () => box.checked
    ? bindZone(CFG, domain, failedRecords, true)
    : bindZone(CFG, domain, CFG.records);
  const copy = copyButton("Copy BIND records", text);
  const save = el("button", "copy", "Download BIND file");
  save.type = "button";
  save.addEventListener("click", () => downloadText(`${domain}.thundermail.zone`, text()));
  const label = el("label", "inline");
  label.htmlFor = "bindfailed";
  label.append(box, " Only failed records");
  const note = el("span", "bindnote");
  const actions = el("div", "actions bind");
  actions.append(copy, save, label, note);
  const pre = el("pre", null, text());
  box.addEventListener("change", () => {
    const empty = box.checked && !failedRecords.length;
    copy.disabled = save.disabled = empty;
    note.textContent = empty ? "Nothing failed: there are no records to export." : "";
    pre.textContent = empty ? "" : text();
  });
  wrap.append(actions, pre);
  return wrap;
}

// "Explain each record" (issue #28): shows or hides the purpose line under each
// record. The choice is kept on #results, so a new check keeps it.
function explainToggle() {
  const box = el("input");
  box.type = "checkbox";
  box.id = "explain";
  box.checked = $("results").classList.contains("explain");
  box.addEventListener("change", () => $("results").classList.toggle("explain", box.checked));
  const label = el("label", "inline");
  label.htmlFor = "explain";
  label.append(box, " Explain each record");
  return label;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

async function runCheck(evt) {
  evt.preventDefault();
  const domain = $("domain").value.trim().replace(/\.$/, "");
  if (!domain) return;
  // A provider the app picked itself for an earlier domain is not a user choice:
  // detect again.
  let provider = autoProvider() ? "" : $("provider").value;
  const resolver = $("resolver").value;

  updateUrl(); // reflect current form state into the (bookmarkable) URL

  if (!HOSTNAME.test(domain)) {
    $("results").replaceChildren();
    $("resultsactions").replaceChildren();
    $("fixes").replaceChildren();
    $("dnsprovider").textContent = "";
    $("summary").textContent = `“${domain}” is not a valid domain name.`;
    return;
  }

  $("check").disabled = true;
  $("summary").textContent = `Checking ${domain}…`;
  $("results").replaceChildren();
  $("resultsactions").replaceChildren();
  $("fixes").replaceChildren();
  $("dnsprovider").textContent = "";

  const url = shareUrl(); // captured now, so a later form edit can't skew the copy
  let passed = 0;
  const failures = [];
  const failedRecords = []; // raw records, for the "Only failed records" BIND export
  const failedNeeds = []; // need of each failed record, for the Result line (issue #28)
  const rows = []; // one entry per record, for the copyable results table
  let currentGroup = null;
  let groupEl = null;

  try {
    // Find the DNS provider from the nameservers (issue #31). If the user did not
    // pick a provider, select the detected one in "Show fixes for".
    // If it has no fix steps for the provider, fall back to generic and offer a
    // pre-filled GitHub issue to request them.
    let providerText = "";
    let detected = false;
    let fallback = "";
    let issue = null;
    try {
      const [, result] = await detect(resolver, domain);
      providerText = providerLine(result);
      const fixes = fixesFor(result);
      if (wantsIssue(result)) issue = issueText(result);
      if (!provider) {
        provider = fixes ?? "generic";
        detected = true;
        if (!fixes) fallback = fallbackReason(result);
      }
    } catch (e) {
      providerText = `DNS provider: unknown (lookup error: ${e.message})`;
    }
    const sel = $("provider");
    if (detected) {
      sel.value = provider;
      sel.dataset.auto = provider;
    } else if (!provider) {
      sel.value = "";
      delete sel.dataset.auto;
    }
    $("dnsprovider").textContent = providerText;
    if (issue) {
      const a = el("a", null, "file a GitHub issue");
      a.href = `${ISSUE_URL}?${new URLSearchParams(issue)}`;
      a.target = "_blank";
      a.rel = "noopener";
      $("dnsprovider").append(el("br"),
        "There are no fix steps for this provider yet. To request them, ", a, ".");
    }

    for (const rec of CFG.records) {
      if (rec.type !== currentGroup) {
        currentGroup = rec.type;
        groupEl = el("div", "group");
        groupEl.appendChild(el("h2", null, CFG.group_headers[currentGroup]));
        $("results").appendChild(groupEl);
      }

      const ctx = resolveRecord(rec, domain);
      ctx.match = valueOf(ctx, CFG, "match");
      ctx.value = valueOf(ctx, CFG, "value");
      const expected = ctx.match;

      let answers = [];
      let actual = "";
      try {
        answers = await query(resolver, ctx.qname, rec.type);
        actual = answers.join(" / ");
      } catch (e) {
        actual = `(lookup error: ${e.message})`;
      }

      const mode = CFG.value_templates[rec.type].match_mode ?? "contains";
      let status = checkAnswers(expected, answers, mode);
      if (rec.key && status === "ok") status = keyStatus(status, await keyQuery(resolver, expected), rec.key);
      const ok = status === "ok";
      const row = el("div", "row");
      row.appendChild(el("span", `badge ${ok ? "ok" : "fail"}`, ok ? "OK" : "FAIL"));
      const rlabel = row.appendChild(el("span", "rlabel", labelOf(rec)));
      if (needOf(rec) !== "required") rlabel.appendChild(el("span", "need", ` (${needOf(rec)})`));
      if (ok) {
        row.appendChild(el("span", "rval", cap(actual)));
        passed++;
      } else {
        row.appendChild(el("span", "rval miss",
          `${failureText(mode, status, expected)}  —  got: ${cap(actual) || "(nothing)"}`));
        if (status !== "nokey") { // a missing key is not fixed in the DNS panel
          failures.push(ctx);
          failedRecords.push(rec);
        }
        failedNeeds.push(needOf(rec));
      }
      groupEl.appendChild(row);
      // What the record is for, shown when "Explain each record" is checked.
      if (rec.purpose) groupEl.appendChild(el("div", "purpose", rec.purpose));
      rows.push({
        ok,
        status,
        record: `${rec.type} ${labelOf(rec)}`,
        need: needOf(rec),
        expected: `${expected}${MATCH_NOTES[mode] ?? " (must contain)"}`,
        found: cap(actual) || "(nothing)",
      });
    }

    $("summary").textContent = resultSummary(passed, failedNeeds);
    $("resultsactions").appendChild(copyButton(
      "Copy results", resultsMarkdown(domain, resolver, passed, rows, url, providerText)));
    $("resultsactions").appendChild(explainToggle());

    if (provider === BIND) {
      $("fixes").appendChild(el("h2", null, `BIND zone file for ${domain}:`));
      $("fixes").appendChild(bindSection(domain, failedRecords));
    } else if (failures.length && provider) {
      const format = $("fixformat").value;
      $("fixes").appendChild(
        el("h2", null, `How to fix ${failures.length} record(s) in ${provider}` +
          (fallback ? `, because ${fallback}:`
            : detected ? " (detected from the nameservers):" : ":")));
      $("fixes").appendChild(el("div", "actions")).appendChild(copyButton(
        "Copy fix instructions",
        fixesMarkdown(CFG, provider, domain, failures, format, url)));
      if (format === "long") {
        for (const ctx of failures) {
          const card = el("div", "fix");
          card.appendChild(el("h3", null, `${ctx.type} ${ctx.label ?? ctx.host}`));
          card.appendChild(el("pre", null, renderFix(CFG, provider, ctx).join("\n")));
          $("fixes").appendChild(card);
        }
      } else {
        for (const [rtype, ctxs] of groupByType(failures)) {
          $("fixes").appendChild(fixTable(CFG, provider, rtype, ctxs));
        }
      }
    } else if (failures.length) {
      $("fixes").appendChild(el("p", "note",
        'Pick a provider in "Show fixes for" and re-check to see exactly what to enter.'));
    }
  } finally {
    $("check").disabled = false;
  }
}

// provider.html (issue #32) also loads this file for the shared functions, but it
// has no "Show fixes for" select and wires itself up in provider.js.
if ($("provider")) loadConfig().then(() => {
  $("form").addEventListener("submit", runCheck);
  // Once the user picks a provider, it is their choice, not a detected one.
  $("provider").addEventListener("change", () => delete $("provider").dataset.auto);
  applyStateFromUrl();
});
