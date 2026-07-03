# Changelog

All notable changes to this project are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [1.0.1] - 2026-07-03

### Added
- Per-page performance breakdown (`performance.pages`, JSON report only) and a
  deduplicated `uniqueRequestCount` alongside the existing raw `requestCount`.
- `performance` issues: an image over 500KB or a page over 3MB now surfaces as its
  own warning-level finding instead of only showing up as a number in the summary.
- `tier` field (`action` / `review` / `noise`) on every issue and pattern, collapsing
  severity and confidence into one triage signal.
- `scope` field (`site` / `external`) on links, external-links and performance
  issues, so a stale link or oversized asset that actually points back at your own
  domain (via `www`, a subdomain, or a bare-domain variant) is distinguished from a
  genuine third-party problem.
- `summary.actionIssues` / `reviewIssues` / `noiseIssues` and `summary.siteIssues` /
  `selfReferentialExternalLinks` counts in the JSON report.
- External link redirects to a known rebrand (`twitter.com` → `x.com`, `oculus.com`
  → `meta.com`), a known link shortener (`t.co`, `bit.ly`, `tinyurl.com`, etc.), or a
  same-page redirect that only normalizes the domain (`www`/bare) or protocol
  (`http` → `https`), are now reported as informational instead of a warning, since
  none of those are actually broken links.

### Changed
- External link and image checks now try a plain HTTP request first, falling back to
  a real browser navigation only when that fails (bot-blocking, CDN protocol
  mismatches), instead of always paying for a full browser navigation.
- `issues` and `patterns` in the JSON report are sorted by `tier`, then `scope`, then
  affected page count, instead of just page count.

### Fixed
- Improved the layout of the HTML report.

## [1.0.0] - 2026-07-02

Initial release.

### Added
- Crawler-based checks for HTTP integrity, internal and external links, images,
  video embeds, CSS, JavaScript, fonts, favicons/icons, Open Graph assets, canonical
  URLs, performance metrics and other embedded resources.
- Console, HTML and JSON reporters, with the JSON report structured for AI coding
  agents: issues deduplicated, confidence-scored, and grouped into patterns.
- Dual progress bars for the crawl and check phases.
