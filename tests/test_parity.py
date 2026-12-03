#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.
"""Python↔JS interpreter parity.

The CLI (verify_thundermail_dns.py) and the web app (app.js) duplicate the same
tiny interpreter, and CLAUDE.md's #1 rule is that they must never drift. This
test runs a shared fixture (tests/fixtures/parity_cases.json) through the Python
functions and, via a Node harness (tests/parity/run_js.mjs), through the JS ones,
then asserts the results are identical. Skips gracefully if `node` is missing.
"""

import json
import shutil
import subprocess
import unittest
from pathlib import Path

import dns_provider as dp
import verify_thundermail_dns as v

ROOT = Path(__file__).parent.parent
CFG = json.loads((ROOT / "records.json").read_text())
NS_TABLE = json.loads((ROOT / "nameservers.json").read_text())["providers"]
CASES = json.loads((Path(__file__).parent / "fixtures" / "parity_cases.json").read_text())
HARNESS = Path(__file__).parent / "parity" / "run_js.mjs"


def python_results() -> dict:
    match = []
    for c in CASES["matchCases"]:
        status = v.check_answers(c["expected"], c["answers"], c["mode"])
        # The wording travels with the status: a conflict that reads like a plain
        # "expected: …" in one front-end and not the other is exactly the drift
        # this test exists to catch.
        match.append({"status": status,
                      "text": v.failure_text(c["mode"], status, c["expected"])})
    resolve = []
    for c in CASES["resolveCases"]:
        ctx = v.resolve_record(c["record"], c["domain"])
        ctx["match"] = v.value_of(ctx, CFG, "match")
        ctx["value"] = v.value_of(ctx, CFG, "value")
        resolve.append({k: ctx[k] for k in (
            "qname", "fqdn", "subhost", "service", "protocol",
            "srvhost", "srvsubhost", "bareservice", "bareprotocol",
            "match", "value")})
    bind_quote = [v.bind_quote(s) for s in CASES["bindQuoteCases"]]
    bind_zone = []
    for c in CASES["bindZoneCases"]:
        records = (CFG["records"] if c["hosts"] is None
                   else [r for r in CFG["records"] if r["host"] in c["hosts"]])
        bind_zone.append(v.bind_zone(CFG, c["domain"], records, c["failedOnly"]))
    nameservers = []
    for c in CASES["nameserverCases"]:
        result = dp.detect_provider(c["hosts"], NS_TABLE)
        wants = dp.wants_issue(result)
        nameservers.append({"result": result, "fixes": dp.fixes_for(result),
                            "reason": dp.fallback_reason(result), "wantsIssue": wants,
                            "issue": dp.issue_text(result) if wants else None})
    zones = [dp.zone_candidates(d) for d in CASES["zoneCandidateCases"]]
    needs = [{"label": v.tagged_label(c["record"]),
              "summary": v.result_summary(13 - len(c["failed"]), c["failed"])}
             for c in CASES["needCases"]]
    keys = []
    for c in CASES["keyCases"]:
        status = v.key_status(c["status"], c["keys"], c["want"])
        keys.append({"status": status, "text": v.failure_text("exact", status, "x")})
    return {"keys": keys, "needs": needs, "match": match, "resolve": resolve,
            "bindQuote": bind_quote, "bindZone": bind_zone,
            "nameservers": nameservers, "zones": zones}


@unittest.skipUnless(shutil.which("node"), "node not installed")
class TestParity(unittest.TestCase):
    def test_js_matches_python(self):
        payload = json.dumps({
            "cfg": CFG,
            "matchCases": CASES["matchCases"],
            "resolveCases": CASES["resolveCases"],
            "bindQuoteCases": CASES["bindQuoteCases"],
            "bindZoneCases": CASES["bindZoneCases"],
            "nsTable": NS_TABLE,
            "nameserverCases": CASES["nameserverCases"],
            "zoneCandidateCases": CASES["zoneCandidateCases"],
            "needCases": CASES["needCases"],
            "keyCases": CASES["keyCases"],
        })
        proc = subprocess.run(
            ["node", str(HARNESS)],
            input=payload, capture_output=True, text=True, timeout=30,
        )
        self.assertEqual(proc.returncode, 0, f"node harness failed:\n{proc.stderr}")
        js = json.loads(proc.stdout)
        py = python_results()

        # Sanity: the fixture's declared verdicts agree with Python's matcher.
        for case, got in zip(CASES["matchCases"], py["match"]):
            self.assertEqual(got["status"], case["verdict"], case["name"])
        for case, got in zip(CASES["keyCases"], py["keys"]):
            self.assertEqual(got["status"], case["verdict"], case["name"])
        for case, got in zip(CASES["nameserverCases"], py["nameservers"]):
            self.assertEqual([p["key"] for p in got["result"]["providers"]],
                             case["expectKeys"], case["name"])
            self.assertEqual(got["fixes"], case["expectFixes"], case["name"])
            self.assertEqual(got["wantsIssue"], case["expectIssue"], case["name"])

        self.assertEqual(js["match"], py["match"],
                         "check_answers()/failure_text() diverged")
        self.assertEqual(js["resolve"], py["resolve"],
                         "resolve_record/value_of diverged")
        self.assertEqual(js["bindQuote"], py["bindQuote"], "bind_quote() diverged")
        self.assertEqual(js["bindZone"], py["bindZone"], "bind_zone() diverged")
        self.assertEqual(js["nameservers"], py["nameservers"],
                         "detect_provider()/fixes_for()/fallback_reason()/wants_issue()/issue_text() diverged")
        self.assertEqual(js["zones"], py["zones"], "zone_candidates() diverged")
        self.assertEqual(js["needs"], py["needs"], "tagged_label()/result_summary() diverged")
        self.assertEqual(js["keys"], py["keys"], "key_status()/failure_text() diverged")


if __name__ == "__main__":
    unittest.main()
