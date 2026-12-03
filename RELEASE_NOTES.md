# Release notes

Chronological record of provider-remediation support added to `dns-scripts`. Each
provider is pure data in [`records.json`](records.json); both front-ends (the
`verify_thundermail_dns.py` CLI and the `index.html`/`app.js` web app) pick it up
automatically. See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the onboarding workflow
and the verification bar every provider is held to.

## Providers

| Provider      | Added      | Verification                                                                 |
| ------------- | ---------- | ---------------------------------------------------------------------------- |
| `namecheap`   | 2026-07-02 | **Re-verified 2026-08-11** against live panel screenshots of all four rows; SRV and the MX/CNAME labels had changed (see notes). |
| `squarespace` | 2026-07-02 | Field conventions verified against Squarespace's docs.                       |
| `generic`     | 2026-07-02 | Provider-agnostic FQDN/value fallback — nothing panel-specific to verify.    |
| `cosmotown`   | 2026-07-07 | Verified against a live panel (cosmotown.example.com); quirks confirmed from a record-list screenshot. |
| `bunny`       | 2026-07-13 | Verified against bunny.net's official docs (docs.bunny.net/docs/dns-records). |
| `spaceship`   | 2026-07-13 | **Unverified.** Inferred from a zone-import screenshot + Spaceship's Spacemail docs. |
| `godaddy`     | 2026-07-14 | **Unverified.** From GoDaddy's help docs + a live SRV add-form screenshot; not confirmed end-to-end. |
| `ionos`       | 2026-07-16 | **Unverified.** From IONOS's help docs + a live SRV add-form screenshot; not confirmed end-to-end. |
| `ovh`         | 2026-07-16 | **Unverified.** From OVHcloud's help docs + a live TXT/SPF wizard screenshot; MX/SRV wizards not screenshotted. |
| `hover`       | 2026-07-20 | **Unverified.** From Hover's help docs + a live SRV Edit-DNS-Record screenshot; MX/TXT/CNAME not screenshotted. |
| `digitalocean`| 2026-07-21 | **Unverified.** From DigitalOcean's help docs + a live SRV Create-a-record screenshot; trailing-dot rule confirmed live on digitalocean.example.com. |
| `porkbun`     | 2026-07-23 | **Unverified.** From Porkbun's KB add-record (231) + SRV (109) articles; no-trailing-dot confirmed live on porkbun.example.com. |
| `metanet-plesk`| 2026-07-28 | **Unverified.** METANET's Plesk panel (German UI). From METANET's Plesk DNS docs + a live SRV form screenshot; no-trailing-dot confirmed live on thundermail.metanet.example.com; MX/CNAME labels not screenshotted. |
| `cloudflare`  | 2026-08-27 | Field labels for all four types read off live *Add record* dialogs (2026-08-26); no-trailing-dot, bare SRV label and manual TXT quoting confirmed on a live zone. Not yet run end-to-end (13/13). |
| `easydns`     | 2026-11-12 | MX and SRV forms read off live screenshots (TBPRO ticket 10945). SRV cannot be saved (CNAME target). **TXT/CNAME unverified.** |

<details>
<summary><h2>⚠️ Pending verification</h2></summary>

**`spaceship` is unverified.** To promote it (do this when you have a live Spaceship
panel open):

1. Open the panel and click **+ Add record** for one record of each type
   (MX / SRV / TXT / CNAME) — the *manual* form, not the zone-import preview.
2. Confirm three things:
   - The exact field labels in the add form (is it `Host` or `Hostname`? etc.).
   - ~~**SRV host** — one field or split?~~ **Resolved 2026-07-14:** Spaceship's
     public API models SRV with a single combined `name` (`_caldavs._tcp`), not a
     split service/protocol — so the combined form we ship is correct (see the
     `spaceship` notes below). The import-preview split was a UI display quirk.
   - Whether CNAME/MX targets need a trailing dot (the import preview stored one).
3. Fix `records.json` if anything differs, then remove the `UNVERIFIED —` prefixes
   from the four `spaceship` headers, and delete the unverified notes in
   [`README.md`](README.md) and the `spaceship` section below.

Details and reasoning are in the [`spaceship` notes](#spaceship-spaceshipcom--unverified).

**`godaddy` is unverified.** To promote it (do this when you have a live GoDaddy
panel open):

1. Open **DNS → DNS Records → Add New Record** and pick each Type
   (MX / SRV / TXT / CNAME) in turn.
2. Confirm three things:
   - The exact field labels in the add form (the SRV form screenshot shows
     `Type / Service / Protocol / Name / Value / Priority / Weight / Port`; check
     the MX/TXT/CNAME forms match `Type / Name / Priority / Value` etc.).
   - **Apex Name** is entered as `@` (what we ship), not left blank.
   - Whether CNAME/MX/SRV targets (Value) need a trailing dot.
3. Fix `records.json` if anything differs, then remove the `UNVERIFIED —` prefixes
   from the four `godaddy` headers, and delete the unverified notes in
   [`README.md`](README.md) and the `godaddy` section below.

Details and reasoning are in the [`godaddy` notes](#godaddy-godaddycom--unverified).

**`ionos` is unverified.** To promote it (do this when you have a live IONOS panel
open):

1. Open **Domains & SSL → gear next to the domain → DNS → ADD RECORD** and pick each
   Type (MX / SRV / TXT / CNAME) in turn. CNAME is reached via **Manage Subdomains →
   gear on the subdomain → DNS** instead.
2. Confirm three things:
   - The exact field labels in the add form (the SRV form screenshot shows
     `Type / Service / Protocol / Host name / Points to / Priority / Weight / Port`;
     check MX/TXT match `Host name / Points to / Value` and CNAME uses
     `Hostname / Point to`).
   - **Apex Host name** is entered as `@` (what we ship) for MX/TXT, not left blank.
   - Whether the SRV **Protocol** dropdown offer matches `TCP` and whether any target
     needs a trailing dot (the CNAME doc says enter it without one).
3. Fix `records.json` if anything differs, then remove the `UNVERIFIED —` prefixes
   from the four `ionos` headers, and delete the unverified notes in
   [`README.md`](README.md) and the `ionos` section below.

`ionos.example.com` is already correctly configured on IONOS, so it is a ready-made
target: `verify_thundermail_dns.py ionos.example.com` should report 13/13.

Details and reasoning are in the [`ionos` notes](#ionos-ionoscom--unverified).

**`ovh` is unverified.** To promote it (do this when you have a live OVHcloud panel
open):

1. Open **Web Cloud → DNS zones → your domain → DNS zone → Add an entry** and pick each
   type (MX / SRV / TXT / CNAME) in turn.
2. Confirm three things:
   - The exact field labels in each wizard (the TXT/SPF wizard screenshot shows
     `Sub-domain / TTL / Value`; the **MX** and **SRV** wizards were **not**
     screenshotted — verify their labels and, for SRV, whether Priority/Weight/Port/
     Target are separate fields or one combined string).
   - **Apex Sub-domain** is left **empty** (what we ship), not `@`.
   - Whether **MX and SRV targets need a trailing dot** (we ship one on all FQDN
     targets, since the docs say OVH appends your domain to an unpunctuated target;
     the CNAME trailing dot is documented, MX/SRV is inferred).
3. Fix `records.json` if anything differs, then remove the `UNVERIFIED —` prefixes
   from the four `ovh` headers, and delete the unverified notes in
   [`README.md`](README.md) and the `ovh` section below.

`ovh.example.com` is already correctly configured on OVH (NS `ns200.anycast.me`), so it is a
ready-made target: `verify_thundermail_dns.py ovh.example.com` should report 13/13, and
`--resolver ns200.anycast.me` queries OVH authoritatively.

Details and reasoning are in the [`ovh` notes](#ovh-ovhcloudcom--unverified).

**`digitalocean` is unverified.** To promote it (do this when you have a live DigitalOcean
panel open):

1. Open **Networking → Domains → your domain → Create a record** and pick each type
   (MX / SRV / TXT / CNAME) in turn.
2. Confirm three things:
   - The exact field labels in each form (the SRV dialog screenshot shows
     `Hostname / Will direct to / Port / Priority / Weight`; the **MX / TXT / CNAME**
     labels come from the docs — verify `Mail provider's mail server`, `TXT Value`, and
     `Is an alias of`).
   - **Apex Hostname** is `@` (what we ship), not blank.
   - Whether **MX and CNAME targets need a trailing dot** (we ship one on all FQDN
     targets; the SRV trailing-dot is confirmed live, MX/CNAME is inferred from
     DigitalOcean's general "appends your domain to an unpunctuated target" behaviour).
3. Fix `records.json` if anything differs, then remove the `UNVERIFIED —` prefixes
   from the four `digitalocean` headers, and delete the unverified notes in
   [`README.md`](README.md).

`digitalocean.example.com` is DigitalOcean-hosted (NS `ns1`/`ns2`/`ns3.digitalocean.com`), so it is a
ready-made target: `--resolver ns1.digitalocean.com` queries DigitalOcean authoritatively.
Its 5 SRV records are currently *broken* — the target was entered without a trailing dot,
so it came back as `mail.thundermail.com.digitalocean.example.com` — which both confirms the trailing-dot
rule and makes fixing them a good end-to-end test of the emitted `digitalocean` SRV fixes.

**`porkbun` is unverified.** To promote it (do this when you have a live Porkbun
panel open):

1. Open the **DNS** button under your domain → **Manage DNS Records → + Add Record** and
   pick each type (MX / SRV / TXT / CNAME) in turn.
2. Confirm three things:
   - The exact value-field label per type (we ship `Answer` for MX/SRV/TXT and `Target`
     for CNAME; the UI labels it contextually — `IPv4 Address`, `Target`, `Answer / Value`).
   - **Apex Host** is left **blank** (what we ship), not `@`; and MX/SRV show a separate
     **Priority** field with Weight/Port/Target packed into the SRV Answer.
   - Whether targets tolerate no trailing dot (we ship targets verbatim, no dot) — confirmed
     live for MX/CNAME on `porkbun.example.com`; re-confirm for SRV once SRV records exist there.
3. Fix `records.json` if anything differs, then remove the `UNVERIFIED —` prefixes
   from the four `porkbun` headers, and delete the unverified notes in
   [`README.md`](README.md).

`porkbun.example.com` is Porkbun-hosted (NS `curitiba`/`fortaleza`/`maceio`/`salvador.ns.porkbun.com`),
so it is a ready-made target: `--resolver curitiba.ns.porkbun.com` queries Porkbun
authoritatively. Its MX/TXT/CNAME records are already correct (8/13); its 5 SRV records
aren't added yet, so adding them there is a good end-to-end test of the emitted `porkbun`
SRV fixes.

**`metanet-plesk` is unverified.** To promote it (do this with a live METANET Plesk panel
open):

1. Open **Websites & Domains → your domain → DNS-Einstellungen → Eintrag hinzufügen** and
   pick each type (MX / SRV / TXT / CNAME) in the **Eintragstyp** dropdown.
2. Confirm three things:
   - The exact German **MX** and **CNAME** field labels (we ship `Mail-Exchange-Server`
     and `Kanonischer Name` from Plesk's docs; only the SRV and TXT forms were
     screenshotted).
   - **Priorität** is a dropdown for MX too, and it offers an entry for `10`.
   - Targets are stored **verbatim without a trailing dot** (confirmed live for MX/SRV on
     `thundermail.metanet.example.com`; re-confirm for CNAME).
3. Fix `records.json` if anything differs, then remove the `UNVERIFIED —` prefixes from the
   `metanet-plesk` MX/SRV/CNAME headers (TXT ships without one — its form is documented),
   and delete the unverified notes in [`README.md`](README.md).

`thundermail.metanet.example.com` is METANET-hosted (NS `ns1`/`ns2.hera.metanet.ch`), so it is a
ready-made target: `--resolver ns1.hera.metanet.ch` queries METANET authoritatively. It is
at 12/13 — its `_imaps._tcp` SRV target was entered as the zone apex instead of
`mail.thundermail.com`, so fixing that one is a good end-to-end test of the emitted
`metanet-plesk` SRV fixes.

</details>

<details>
<summary><h2>Notes</h2></summary>

### `bunny` (bunny.net)

Added 2026-07-13. First drafted from a record-list screenshot (the `bunny.example.com`
zone), then **corrected and verified** the same day against bunny.net's official
docs ([DNS records](https://docs.bunny.net/docs/dns-records)). The confirmed
conventions:

- The add-record dialog is a **single form** with a **Type** dropdown (not per-type
  sections like Cosmotown) and fields **Hostname / Type / TTL / Value**.
- **Hostname** is left **empty for the root domain** (the `subhost` pattern) — never
  `@`; bunny lists apex records under the full domain name.
- There is **one Value field with no separate Priority / Weight / Port fields**, so
  MX and SRV put the whole record string in Value (`{match}`) — e.g. MX
  `10 mail.thundermail.com`, SRV `0 0 443 mail.thundermail.com`. The record-list
  screenshot corroborated this (MX displayed as `10 mail.thundermail.com`).
- The record list's **Weight** column is bunny's A/AAAA load-balancing "Routing
  Weight" (0-100, under Advanced Settings), **not** the SRV weight — so it does not
  factor into any of the Thundermail records.

Corrections made from the initial screenshot-only draft: the field is **Hostname**
(not "Name"); MX/SRV use a single **Value** (not separate Priority/Weight/Port);
dropped the unverified CNAME "no trailing dot" note.

**Live validation (2026-07-13):** ran the CLI against the real bunny.net-hosted
`bunny.example.com` (delegated to `kiki`/`coco.bunny.net`) → **13/13 passed, exit 0**.
Driven by Zendesk ticket [6750](https://tbpro.zendesk.com/agent/tickets/6750).
Every value bunny.net serves matches the expected strings byte-for-byte, including
`MX 10 mail.thundermail.com` and `SRV 0 1 443 mail.thundermail.com` — confirming the
single-`Value`-field (`{match}`) remediation produces exactly what the panel stores.

### `spaceship` (spaceship.com) — unverified

Added 2026-07-13 for Zendesk ticket
[6672](https://tbpro.zendesk.com/agent/tickets/6672). Marked **unverified** because
the two sources only partly cover it:

- A **zone-import preview** screenshot from the real `cosmotown.example.com` zone
  (CONTRIBUTING artifact type 2, and specifically the *import* view — not the
  higher-priority manual add-record form, type 1).
- Spaceship's official docs
  ([Required DNS records for Spacemail](https://www.spaceship.com/knowledgebase/spacemail-dns-records-third-party-domain/)),
  which document **Spacemail's own** records (`mx1.spacemail.com`, …), a *different*
  record set — so they confirm the panel's column labels but not the Thundermail
  entries.

What the sources agree on and we encoded:

- Columns are **Host / Type / Value / TTL** (docs call Host "Hostname"); the panel
  auto-appends the domain to Host and uses **`@` for the root** (not blank).
- **MX** has a separate **Priority** field alongside the target Value.
- **SRV** breaks out **Priority / Weight / Port / Target** as separate fields.
- The provider headers themselves carry an `UNVERIFIED` prefix so CLI/web users see
  the caveat inline.

Still **unverified** against a live manual add-record form:

- Exact field labels in the *add* form (vs. the import preview).
- Whether CNAME/MX targets need a trailing dot (the import view showed them stored
  with one).

**SRV host — resolved 2026-07-14.** The import view split the SRV host into
`_caldavs` + `_tcp` (service + protocol) fields, which cast doubt on the combined
`_caldavs._tcp` we ship. Reading Spaceship's public API DNS model settles it: the API
represents an SRV record with a **single combined `name`** (e.g. `_caldavs._tcp`) plus
separate `priority` / `weight` / `port`, with **no split service/protocol** — confirmed
against [docs.spaceship.dev](https://docs.spaceship.dev/) and the `dns.ts` schema in the
community MCP server [`hlebtkachenko/spaceship-mcp`](https://github.com/hlebtkachenko/spaceship-mcp)
(generic `name` / value / `priority` / `weight` / `port` per record). So the combined
`_caldavs._tcp` is correct at the data level and the split was a display quirk of the
*import* view. (Contrast `godaddy`, whose *manual add form* genuinely splits Service and
Protocol into separate inputs — a UI-layout difference, not a difference in the stored
record.)

A community Spaceship **MCP server** (wraps the REST API; auth via
`SPACESHIP_API_KEY` / `SPACESHIP_API_SECRET`) can drive a *functional* verification —
create the 13 Thundermail records via its `ss_dns_save` tool on a live Spaceship-hosted
domain, then `verify_thundermail_dns.py <domain> --resolver <Spaceship NS> --provider
spaceship` should report 13/13 (same approach that validated `bunny` against
`bunny.example.com`). That would confirm the record **values** and the combined-`name`
decision, but the API is a different surface than the manual web form, so it still
wouldn't nail the form's field **labels** (item 1) or the trailing-dot UI behavior
(item 3) — a screenshot of the live add form remains the way to fully promote.

To promote to verified: capture the manual add-record form for one record of each
type, confirm the field sets, then drop the `UNVERIFIED` prefixes in `records.json`
and the note here and in [`README.md`](README.md).

### `godaddy` (godaddy.com) — unverified

Added 2026-07-14 for internal ticket 6850 (`6850_GODADDY_CUSTOM_DOMAIN`). Marked
**unverified**: the conventions come from GoDaddy's official help articles plus a
screenshot of the live **SRV** add-record form, but haven't been confirmed end-to-end
by adding all 13 records on a live GoDaddy-hosted domain. Sources:
[MX](https://www.godaddy.com/en-ca/help/add-an-mx-record-19234),
[TXT](https://www.godaddy.com/en-ca/help/add-a-txt-record-19232),
[SPF](https://www.godaddy.com/en-ca/help/add-an-spf-record-19218),
[CNAME](https://www.godaddy.com/en-ca/help/add-a-cname-record-19236),
[SRV](https://www.godaddy.com/en-ca/help/add-an-srv-record-19216).

What the docs + screenshot establish and we encoded:

- The add-record dialog is a **single form** with a **Type** dropdown (like `bunny`
  / `spaceship`, not per-type sections like Cosmotown). Path: **Domain Portfolio →
  domain → DNS → DNS Records → Add New Record**.
- **Name** is entered as **`@` for the root domain** (GoDaddy uses `@`, not a blank
  field — the `{host}` pattern, unlike bunny/cosmotown's blank apex).
- **MX** has a separate **Priority** field; **Value** is the mail host alone.
- **SRV** is the most decomposed of any provider: the form breaks the
  `_service._protocol` label into separate **Service** (`_jmap`) and **Protocol**
  (`_tcp`) fields, plus **Name** (`@` at the apex), **Value** (target), and separate
  **Priority / Weight / Port**. This is the first provider to need it, so it added
  `{service}` / `{protocol}` / `{srvhost}` tokens to the shared interpreter in
  **both** `verify_thundermail_dns.py` and `app.js` (derived by splitting the SRV
  host label on `.`; kept in sync per CLAUDE.md).
- **SPF** is added as a plain **TXT** record (GoDaddy's SPF help article is just a
  TXT with an SPF value), so it uses the TXT field set.
- The provider headers carry an `UNVERIFIED —` prefix so CLI/web users see the
  caveat inline.

Still **unverified** against a live end-to-end add: the exact MX/TXT/CNAME field
labels (only the SRV form was screenshotted), and whether any target Value needs a
trailing dot. To promote: add one record of each type on a live GoDaddy-hosted
domain, confirm 13/13 via `--resolver <the domain's GoDaddy authoritative NS>`, then
drop the `UNVERIFIED` prefixes in `records.json` and the notes here and in
[`README.md`](README.md).

### `ionos` (ionos.com) — unverified

Added 2026-07-16 for internal ticket 6911 (`6911_IONOS_DNS_REDACTED_DOT_COM`,
domain `ionos.example.com`). Marked **unverified**: the conventions come from six IONOS
help articles plus a screenshot of the live **SRV** add-record form, but haven't been
confirmed end-to-end by adding all 13 records on a live IONOS-hosted domain. Sources
(IONOS Help): *Using a Domain with Another Provider's Mail Servers (Editing MX
Records)*, *Managing TXT Records*, *Managing SRV Records*, *Configuring a DMARC Record
for a Domain*, *Configuring a CNAME Record for a Subdomain*, *Using IONOS SPF to
Improve Email Delivery*.

What the docs + screenshot establish and we encoded:

- The add-record dialog is a **single form** with a **Type** dropdown (like `godaddy`
  / `bunny` / `spaceship`, not per-type sections like Cosmotown). Path: **Domains & SSL
  → gear next to the domain → DNS → ADD RECORD**.
- **Host name** is entered as **`@` for the root domain** for MX/TXT (the `{host}`
  pattern, not blank like bunny/cosmotown).
- **MX** has a separate **Priority** field; **Points to** is the mail host alone.
- **SRV** is decomposed like GoDaddy — the form splits `_service._protocol` into
  **Service** (`_jmap`) and **Protocol** fields — but with two IONOS-specific twists:
  (1) **Protocol is a `TCP`/`UDP`/`TLS` dropdown**, so `{protocol}` (which yields
  `_tcp`) would not match an option; it is **hard-coded to `TCP`** because all five
  checked SRV records are `_tcp`. (2) The form has both a **Host name** (record
  location → `{srvhost}`, `@` at the apex) and a separate **Points to** (target),
  one field more than GoDaddy's SRV form. This reuses the `{service}` / `{srvhost}`
  tokens already added for `godaddy`, so no interpreter change was needed.
- **SPF** is a plain **TXT** record. IONOS enables its own "IONOS SPF" by default and
  may already have added a TXT (`v=spf1 include:_spf-us.ionos.com ~all`); the TXT
  header notes that the user must replace/merge it so only one SPF record remains.
- **CNAME** is reached via **Manage Subdomains → gear on the subdomain → DNS** (not the
  main DNS tab), and its fields are labelled **Hostname** / **Point to** (vs
  **Host name** / **Points to** elsewhere); the target is entered without a trailing dot.
- The provider headers carry an `UNVERIFIED —` prefix so CLI/web users see the caveat
  inline.

Still **unverified** against a live end-to-end add: the exact MX/TXT/CNAME field labels
(only the SRV form was screenshotted), the SRV Protocol dropdown values, and whether any
target needs a trailing dot. To promote: `ionos.example.com` is already correctly
configured on IONOS, so confirm 13/13 with `verify_thundermail_dns.py ionos.example.com`,
eyeball the emitted `ionos` fix strings against the live panel, then drop the
`UNVERIFIED` prefixes in `records.json` and the notes here and in
[`README.md`](README.md).

### `ovh` (ovhcloud.com) — unverified

Added 2026-07-16 for internal ticket 6837 (`6837_OVH_DNS_PROVIDER_REDACTED`, sample domain
`ovh.example.com`). Marked **unverified**: the conventions come from three OVHcloud help articles
plus a screenshot of the live **TXT/SPF** add-entry wizard, but the **MX** and **SRV**
wizard field layouts were not screenshotted and haven't been confirmed end-to-end. Sources
(OVHcloud Documentation): *Editing an OVHcloud DNS zone*
(docs.ovhcloud.com/en/guides/web-cloud/domains/dns-zone-edit), *Everything you need to know
about DNS zone*, *How to improve email security with an SPF record*
(docs.ovhcloud.com/en/guides/web-cloud/domains/dns-zone-spf).

What the docs + screenshot establish and we encoded:

- Records are added through a **3-step "Add an entry to the DNS zone" wizard** reached from
  the DNS zone table (**Web Cloud → DNS zones → domain → DNS zone → Add an entry**), not a
  flat single form. Step 1 picks the type (A/AAAA/NS/CNAME; CAA/TXT/NAPTR/SRV/…;
  MX/SPF/DKIM/DMARC).
- **Apex Sub-domain is left empty** — the wizard shows the `.yourdomain` suffix beside the
  field and appends it automatically (the `{subhost}` pattern, like bunny/cosmotown, not
  `@`).
- ⚠️ **FQDN targets need a trailing dot.** The docs are explicit for CNAME/URL targets ("if
  you do not punctuate it, your domain name will be automatically added to the end"), so all
  `ovh` MX/SRV/CNAME targets are emitted with a trailing `.` (encoded as `{target}.`). OVH
  is the first provider to require this. The CNAME dot is documented; the MX/SRV dot is
  inferred from the same rule and still needs live confirmation.
- **SRV keeps the `_service._protocol` label combined** in Sub-domain (`{host}`, e.g.
  `_jmap._tcp`) — OVH does **not** split Service/Protocol like `godaddy`/`ionos`, so the
  existing tokens suffice and **no interpreter change was needed**.
- **SPF** uses the plain **TXT** path; the header steers users away from OVH's "Add an
  OVHcloud SPF record" button (which injects `include:mx.ovh.com`).
- The provider headers carry an `UNVERIFIED —` prefix so CLI/web users see the caveat
  inline.

Still **unverified** against a live end-to-end add: the exact **MX** and **SRV** wizard
field labels (only the TXT/SPF wizard was screenshotted), whether the SRV wizard uses
separate Priority/Weight/Port/Target fields, and whether MX/SRV targets truly need the
trailing dot. To promote: `ovh.example.com` is already correctly configured on OVH, so confirm 13/13
with `verify_thundermail_dns.py ovh.example.com` (or `--resolver ns200.anycast.me`), eyeball the
emitted `ovh` fix strings against the live panel, then drop the `UNVERIFIED` prefixes in
`records.json` and the notes here and in [`README.md`](README.md).

### `metanet-plesk` (metanet.ch, Plesk panel) — unverified

Added 2026-07-28 for internal ticket 7194 (`7194_METANET_PLESK`, sample domain
`thundermail.metanet.example.com`), tracked in
[#13](https://github.com/thunderbird/dns-scripts/issues/13). The first **Plesk**-based
panel we support, and the first **German-language** one. Sources: METANET's
[Plesk: DNS-Verwaltung](https://www.metanet.ch/de/support/dns-nameserver/dns/plesk-dns-verwaltung)
help page plus a screenshot of the live *Ressourceneintrag bearbeiten* **SRV** form on
`thundermail.metanet.example.com`. Marked **unverified** because the MX and CNAME field labels come
from Plesk's docs rather than a live add-record form.

What the docs + screenshot establish and we encoded:

- Records are added through a **single form with an `Eintragstyp` (entry type) dropdown**
  (like `bunny`/`godaddy`/`hover`/`digitalocean`/`porkbun`, not per-type sections like
  Cosmotown). Path: **Websites & Domains → your domain → DNS-Einstellungen → Eintrag
  hinzufügen**. Offered types: `NS, A, AAAA, CNAME, MX, PTR, TXT, SRV, DS, CAA`.
- **Field labels are emitted in German with an English gloss** — `Zielhost (Target host)` —
  because that is what the user sees in the panel. Every other provider uses its panel's
  English labels.
- **`Domainname` is left empty at the apex** (the `{subhost}` pattern, like
  bunny/cosmotown/ovh/porkbun, never `@`); the form prints `.yourdomain.` beside the box.
- ⚠️ **SRV splits the label into `Service-Name` + `Protokoll` — without the leading
  underscore.** Both fields carry the hint *"Beispiel: SIP (ohne Unterstrich)"*, and the
  live form shows `imaps` / `tcp` typed bare. The existing `{service}`/`{protocol}` tokens
  yield `_imaps`/`_tcp` (which is what GoDaddy/IONOS/Hover want), so this added **two new
  interpreter tokens, `{bareservice}` and `{bareprotocol}`** (in both `verify_thundermail_dns.py`
  and `app.js`, with a parity fixture). The SRV `Domainname` reuses Hover's
  `{srvsubhost}` (blank at the apex).
- ⚠️ **`Priorität` and `Relative Gewichtung` are dropdowns, not text inputs.** Priority 0 is
  offered (`sehr hoch (0)`), but the **weight dropdown only offers 0/5/10…50**, so
  Thundermail's then-published `weight: 1` was **unenterable**. This is what prompted the
  ignored-weight match mode on `value_templates.SRV`: port/target still match exactly (the
  [#10](https://github.com/thunderbird/dns-scripts/issues/10) protection is intact) but any
  weight passes, since weight only matters between competing targets at the same priority
  and we publish one target per service. The `metanet-plesk` SRV block emits the literal
  dropdown entry `niedrig (0)` for the weight instead of `{weight}`. **Resolved 2026-08-13:**
  the published weight is now `0` too — see
  [#14](https://github.com/thunderbird/dns-scripts/issues/14) and the
  [SRV rule change](#srv-checked-relationally--weight-0-lowest-priority-wins-2026-08-13)
  below.
- **Weight, Port and Target are three separate fields** (`Relative Gewichtung` / `Zielport`
  / `Zielhost`), so SRV uses the individual tokens like `namecheap`/`hover`, not a packed
  `{value}`.
- **Targets are stored verbatim — no trailing dot needed.** Confirmed live: four of the five
  SRV records on `thundermail.metanet.example.com` hold exactly `mail.thundermail.com.` and the MX
  holds `10 mail.thundermail.com.`, i.e. Plesk adds the root dot itself and does *not*
  append the zone name (unlike `ovh`/`digitalocean`).
- **TXT values are auto-quoted by the panel** — METANET's docs spell this out ("*the entry
  type TXT automatically sets the including quotation marks*"), so values are emitted
  unquoted, like `cosmotown`. The field is `TXT-Eintrag`.
- **Two-step save.** New/changed entries are flagged with an exclamation mark and go live
  only when **`Aktualisieren`** (Update) is clicked on the yellow pending-changes banner;
  edits can be batched. All four headers say so, since users otherwise assume the tool is
  wrong when a freshly "added" record still fails.
- **Escape hatch documented in the headers:** METANET sells a paid *Premium Service:
  Individuelle DNS-Einstellungen* — email `support@metanet.ch` with the records and their
  staff enter them. Unlike `cosmotown` (whose panel has no SRV section at all, forcing a
  support hand-off), this is optional here: every record type is self-serviceable.
- The MX/SRV/CNAME headers carry an `UNVERIFIED —` prefix so CLI/web users see the caveat
  inline; TXT ships without one, since its form is documented with a screenshot.

Naming: the key is `metanet-plesk` rather than `plesk` because the form layout is stock
Plesk but the verbatim-target and auto-quoting behaviours were confirmed only on METANET's
build — generalise to `plesk` if another Plesk host shows up.

Still **unverified** against a live end-to-end add: the German **MX** and **CNAME** field
labels, whether the MX `Priorität` dropdown offers `10` (METANET's own default template ships
`MX 10 mail.<domain>.`, so it should), and the CNAME trailing-dot behaviour. To promote:
`thundermail.metanet.example.com` is at 12/13 (only the misconfigured `_imaps._tcp` target is
outstanding), so fix that record using the emitted `metanet-plesk` SRV instructions, confirm
13/13 with `verify_thundermail_dns.py thundermail.metanet.example.com --resolver ns1.hera.metanet.ch`,
eyeball the emitted fix strings against the live panel, then drop the `UNVERIFIED` prefixes in
`records.json` and the notes here and in [`README.md`](README.md).

### `cloudflare` (cloudflare.com)

Added 2026-08-27, tracked in
[#21](https://github.com/thunderbird/dns-scripts/issues/21). Cloudflare turns up
constantly — it is also *underneath* two providers we already ship (Porkbun's DNS is
Cloudflare-backed, and part of Cosmotown's nameserver estate is Cloudflare-fronted) —
but neither of those is the Cloudflare dashboard, so this is its own block.

Drafted from screenshots of the **live *Add record* dialog for all four types**
(MX / SRV / TXT / CNAME, captured 2026-08-26) plus Cloudflare's own docs
([manage DNS records](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/),
[email records](https://developers.cloudflare.com/dns/manage-dns-records/how-to/email-records/),
[zone apex](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-zone-apex/),
[subdomain records](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-subdomain/)).
The conventions:

- A **single "Add record" dialog with a Type dropdown** (the
  `bunny`/`godaddy`/`hover`/`digitalocean`/`porkbun` shape, not per-type sections like
  Cosmotown), reached at *your domain → DNS → Records → Add record*.
- **Apex Name is `@`** — the field's placeholder reads *"Use @ for root"* and the
  zone-apex doc says so explicitly. The `{host}` pattern, not blank `{subhost}`.
- **SRV keeps `_service._protocol` combined** in one **Name** field (placeholder
  `_sip._tcp.example.com`, but the bare label is what you type — Cloudflare appends the
  zone), while **Priority / Weight / Port / Target are four separate fields** — the
  `namecheap`/`hover`/`metanet-plesk` split, not the packed `{value}` of
  `squarespace`/`porkbun`.
- **Weight `0` is enterable** (a plain number input, not METANET's steps-of-5 dropdown),
  so the weight-`0` decision needs no special handling here. MX **Priority** validates as
  *"Enter a value of 0 or more"*, so `10` is fine.
- **Targets are stored verbatim — no trailing dot** (unlike `ovh`/`digitalocean`).
- **TXT `Content` must include the surrounding double quotes.** Cloudflare stores exactly
  what you type and does *not* add them, so `cloudflare` is the **only** provider whose
  TXT template is `"{value}"`; every other provider emits a bare `{value}`. This is the
  precise opposite of `cosmotown`/`metanet-plesk`, where the panel auto-quotes.
- 🚨 **The DKIM CNAMEs must be `Proxy status: DNS only`.** The CNAME dialog defaults the
  toggle to **Proxied** (orange cloud); a proxied CNAME is answered with Cloudflare's own
  addresses instead of the DKIM target, which silently breaks DKIM. The CNAME block says
  so in its header *and* carries `Proxy status` as a field row, so the compact table and
  the per-cell copy both surface it. MX/TXT/SRV have no proxy toggle.

No interpreter change was needed — `{host}`, `{target}`, `{priority}`, `{weight}`,
`{port}` and `{value}` already covered it; the quoting is literal characters around the
token.

**Still to do:** run it end-to-end against a Cloudflare-hosted Thundermail zone (13/13).
Cloudflare assigns a per-zone nameserver pair, so check `dig NS <domain>` first and then
query authoritatively with `--resolver <assigned>.ns.cloudflare.com`. While you are there,
confirm that a DKIM CNAME left on **Proxied** does fail the check the way we describe.

### `namecheap` — panel re-verified, SRV/MX/CNAME changed (2026-08-11)

Namecheap reworked the **Advanced DNS → Add New Record → SRV Record** row. It no longer
has a `Host` field: the label is split into **`Service`** (`_jmap`) + **`Protocol`**
(`_tcp`), followed by `Priority` / `Weight` / `Port` / `Target` and the TTL dropdown —
the same shape as GoDaddy/IONOS/Hover. Two sources agree: a live panel screenshot taken
2026-08-11 (TBPRO ticket 6978) and Namecheap's
[SRV KB article](https://www.namecheap.com/support/knowledgebase/article.aspx/9765/2237/how-to-create-a-srv-record-for-a-domain/),
which lists exactly those fields and says a *subdomain* is appended to the Protocol
value (`_tcp.mc`) instead of being typed into a host box.

Fix (issue [#18](https://github.com/thunderbird/dns-scripts/issues/18)): the `namecheap`
SRV block now emits `Service: {service}` + `Protocol: {protocol}` in place of
`Host: {host}`, and the header says there's no Host field. Pure data — the split tokens
already existed for GoDaddy, so no interpreter change in either front-end. All 13
Thundermail records live at the apex, so plain `{protocol}` (`_tcp`) is correct; the
subdomain-suffix case never arises.

Screenshots of the other three rows, from the same ticket, followed
(issue [#19](https://github.com/thunderbird/dns-scripts/issues/19)):

```
MX Record        Host   Mail Server   Priority   [Automatic ▾]
[TXT Record ▾]   Host   Value                    [Automatic ▾]
[CNAME Record ▾] Host   Target                   [Automatic ▾]
```

- **TXT** is `Host` + `Value` — exactly what we emit, no change.
- **MX** labels the target field **`Mail Server`**, not `Value`; and because it lives in
  *Mail Settings → Custom MX*, the type is fixed text rather than a dropdown, so there's
  **no Type field to fill in**. The `Type: MX Record` row we used to emit was unfillable
  (and, with the per-cell copy buttons, offered a copy into a field that doesn't exist),
  so it's gone — the MX block now matches TXT/CNAME, which never carried one.
- **CNAME** labels its value field **`Target`**, not `Value`. The `(no trailing dot)`
  reader hint stays.

Again pure data, no interpreter change. Verified end-to-end: full suite green,
`glamrocnamecheap.com` still 13/13 exit 0.

### SRV checked relationally — weight `0`, lowest priority wins (2026-08-13)

Thundermail settled the two questions this repo had open about the SRV records
([thunderbird-accounts#1163](https://github.com/thunderbird/thunderbird-accounts/issues/1163),
which answers our [#14](https://github.com/thunderbird/dns-scripts/issues/14)). The
accounts checker's revised message states the rule verbatim:

> This record conflicts. Give the Thundermail target the highest priority by assigning it
> the lowest priority number. The weight may be any value your DNS provider supports.

Two changes here:

1. **The published weight is now `0`, not `1`** — the lowest value, and the one that's
   actually selectable in a constrained panel (METANET's Plesk weight dropdown offers only
   0/5/10…50, which is what started this). Pure data: `records.json` records go from
   `0 1 <port> mail.thundermail.com` to `0 0 <port> mail.thundermail.com`, so every
   provider's fix instructions now print `0`. The published **priority** was already `0`.
2. **SRV priority is compared against the other answers, not against our number.** The
   `value_templates.SRV` match mode is renamed `exact_ignore_weight` →
   **`srv_lowest_priority`**: port and target must still match a whole answer exactly (the
   [#10](https://github.com/thunderbird/dns-scripts/issues/10) protection), weight is still
   ignored, and our target now only has to carry a **strictly lower priority number than
   any other target at that name**.

That second change cuts both ways, which is the point:

- A domain whose records work but sit at, say, priority `10` used to be reported as five
  SRV failures. It now passes — backwards compatible with every properly configured domain.
- A domain where our record is **tied with or out-ranked by** a competing target used to
  *pass* (we only looked for our own answer and ignored the rest). It's now a third status,
  **`conflict`**: the record is published, but it may not win. This is the edge case the
  accounts issue calls out as arguably a feature — a zone like that was already misconfigured,
  and now it's visible.

Interpreter consequences, mirrored in both front-ends as usual: the checker returns a status
string (`ok` / `missing` / `conflict`) instead of a bool — `check_answers()` / `srv_parts()`
in `verify_thundermail_dns.py`, `checkAnswers()` / `srvParts()` in `app.js` — and the FAIL
wording moved into `failure_text()` / `failureText()`. The web app's copied results table
prints a conflict as its own status word (`**CONFLICT**`) rather than `**FAIL**`, so a reader
pasting it into an email isn't sent hunting for a record that's already there.

Tests: the parity fixtures now compare the status *and* the wording across Python/JS (a
conflict that reads one way in the CLI and another in the browser is exactly the drift the
parity test exists to catch), with cases for tie / out-ranked / alone-at-10 / duplicate copies
of our own record / unrankable answers, plus a records.json lint asserting the published
weight is `0`. Full suite green; `glamrocnamecheap.com` still 13/13 exit 0 — it serves
weight `1`, which the relaxed comparison accepts.

### BIND zone file export (2026-10-13)

Both front-ends can now export the Thundermail records as a BIND zone file
([#23](https://github.com/thunderbird/dns-scripts/issues/23)). Many DNS panels
can import this format, and admins who run their own DNS can paste it into a zone.

- **CLI:** `--bind` prints all 13 records and exits. It does no DNS lookups, so it
  works offline. `--bind-failed-only` runs the check, writes the report to stderr,
  and writes only the failed records to stdout.
- **Web:** pick **bind (zone file)** in "Show fixes for". The page shows a preview
  with **Copy BIND records** and **Download BIND file** buttons, and an
  **Only failed records** checkbox.

The output is a fragment: `$ORIGIN` and one line per record, with no `SOA`, `NS`
or `$TTL`. All 13 records is the default. The full export starts with a warning,
because many panels add imported records as duplicates, and two SPF records make
SPF fail. The text comes from a new `bind` block in `records.json`, and a parity
test makes sure that the CLI and the web app produce byte-identical files.

### Find the DNS provider of a domain (2026-11-05)

Both front-ends can now find the DNS provider from the domain's nameservers
([#31](https://github.com/thunderbird/dns-scripts/issues/31)).

- **CLI:** a new script, `uv run dns_provider.py <domain>`, prints the provider and
  each nameserver. `--quiet` prints only the provider key, for scripts. The checker
  also accepts `--provider auto`. It shows the fix steps for the detected provider,
  or the `generic` steps with one line that says why.
- **Web:** "Show fixes for" now starts at **Auto-detect**. The page shows the DNS
  provider above the results and selects its fix steps, unless you picked a
  provider yourself. If there are no fix steps for the provider, the page shows the
  `generic` steps. "Copy results" includes the provider line.
- **Request a provider:** if the provider is unknown, or has no fix steps, both
  front-ends offer a link to a pre-filled GitHub issue. The issue lists the
  nameservers but not the domain, because GitHub issues are public.

The map from nameserver suffix to provider is in a new file, `nameservers.json`,
so `records.json` stays Thundermail-specific. A suffix matches whole labels at the
end of the hostname. If the domain has no NS records, the lookup walks up to the
parent zone. A parity test makes sure that the CLI and the web app give the same
result, and a lint test makes sure that every provider with fix steps can be detected.

### Quick DNS provider lookup page (2026-11-05)

A new page, [`provider.html`](https://thunderbird.github.io/dns-scripts/provider.html),
finds the DNS provider of a domain without the Thundermail check
([#32](https://github.com/thunderbird/dns-scripts/issues/32)). It does only the NS
lookup and shows the provider, the zone, and each nameserver. If there are fix steps
for the provider, it links to the full check with that provider selected. If not, it
links to a pre-filled GitHub issue. **Copy result** puts the result on the clipboard
as Markdown, and `provider.html?domain=example.com` runs the lookup when the page
opens. The checker page links to it. The page reuses the detection code in `app.js`,
so the parity tests cover it.

### Required, recommended, and optional records (2026-11-12)

Each record now says how much Thundermail needs it
([#28](https://github.com/thunderbird/dns-scripts/issues/28)). The MX record and the
three DKIM CNAMEs are required. SPF and DMARC are recommended, because without them
mail can go to spam. The SRV records, MTA-STS, and TLSRPT are optional. The results
show `(recommended)` or `(optional)` after the record name, and the Result line counts
the failures per level. The CLI now exits `0` when all required records pass.
`records.json` also holds a short text for each record that says what it is for:
`--explain` prints it in the CLI, and **Explain each record** shows it on the web page.
The copied results table has a new `Need` column.

### `easydns` (easydns.com) — partly unverified (2026-11-12)

Added from screenshots of the live *Add Record* form in TBPRO ticket 10945
([#34](https://github.com/thunderbird/dns-scripts/issues/34)). The form has a `TYPE`
dropdown. The root host is `@`. The SRV form has `SERVICE` (`_jmap`), `PROTO` (a
`TCP`/`UDP` dropdown), `HOST` (filled in from the two), `PRIO`, `WEIGHT`, `PORT`,
`TARGET` and `TTL`. The MX form has `HOST`, `MAIL SERVER`, `PREF` and `TTL`.

easyDNS does not save the SRV records. With `mail.thundermail.com.` as the target, it
says "CNAME target not allowed for SRV", because `mail.thundermail.com` is a CNAME.
Without the trailing dot, it says "No records set for this host". So the SRV block
says that the records are optional and tells the user to skip them or ask easyDNS
support. The MX record with the same target does save, as the subscriber in the
ticket confirmed, so the MX block is normal. The TXT and CNAME labels (`CONTENT`) are
guesses from the record list, so those two blocks stay `UNVERIFIED —`. The DKIM block
says to pick the CNAME type, because the list also shows a separate `DKIM` type.

### MX conflict: another mail server out-ranks Thundermail (2026-11-27)

The MX check now reports a `conflict` when another MX record has a priority number
that is equal to or lower than the Thundermail one
([#35](https://github.com/thunderbird/dns-scripts/issues/35)). Before, a leftover
`1 aspmx.l.google.com` next to `10 mail.thundermail.com` showed MX as OK, but senders
try the lowest number first, so the mail went to the old server. The new `match_mode`
is `exact_lowest_priority`. The Thundermail record must still be exactly
`10 mail.thundermail.com`. A copy of the Thundermail target at another priority is not
a competitor. MX is required, so a conflict makes the CLI exit with status `1`. The
copied results table shows `**CONFLICT**`, as it does for SRV.

### DKIM key check: the CNAME target has no key (2026-12-03)

The checker now follows the tm1 and tm2 DKIM CNAMEs to their targets and fails a record
with the new `nokey` status when the target has no `v=DKIM1` TXT record
([#36](https://github.com/thunderbird/dns-scripts/issues/36), Zendesk tickets 12092 and
12126). Before, a correct CNAME showed as OK even when its target in
`dkim.thunderhosted.com` returned NXDOMAIN, so the mail was not signed. The customer's
DNS is correct in this case, so the message tells them to make sure that the domain is
added to their Thundermail account, or to contact Thundermail support. A `nokey` record
counts toward the exit status, but it gets no fix steps and no BIND export. tm3 is not
checked, because Thundermail publishes no tm3 key yet. The copied results table shows
`**NO KEY**`.

</details>
