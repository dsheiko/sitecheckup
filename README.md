# static-site-validator

A command-line tool for validating the integrity of a deployed static website. It
crawls the generated site with a real browser and checks that pages, links, images,
video embeds, stylesheets, scripts, fonts, favicons, Open Graph tags, canonical URLs
and other resources are actually working, so regressions get caught before or after
deployment.

It is framework-agnostic. It works with sites built by static site generators such as
Hugo, Jekyll, Eleventy, Zola, Pelican and Hexo, as well as frameworks that support
static export, including Next.js, Astro, Gatsby, SvelteKit and Nuxt. It also works
fine with Markdown-first website builders and anything else that ends up as plain
HTML on a web server.

## Install

```bash
npm install -g static-site-validator
```

or run it without installing:

```bash
npx static-site-validator https://example.com
```

## Usage

```bash
static-site-validator <url> [options]
```

```
<url>              base URL of the deployed site (e.g. https://dsheiko.com)
--depth N          limit crawl depth (default: unlimited)
--concurrency N    parallel pages (default: 2)
--max N            stop after N pages
--timeout N        page timeout in seconds (default: 15)
--wait N           extra ms to wait after page load for JS rendering (default: 0)
--only cats        comma-separated list of checks to run (default: all)
--skip cats        comma-separated list of checks to skip
--no-external      skip external link checking
--json file        write a JSON report to file
--html file        write an HTML report to file
--fail-on level    exit non-zero on "error" (default) or "warning"
--debug            verbose stderr logging
--help, -h         show this help
```

Available check categories for `--only` / `--skip`: `http`, `links`,
`external-links`, `images`, `video`, `css`, `javascript`, `fonts`, `icons`,
`opengraph`, `canonical`, `embeds`.

### Example

```bash
static-site-validator https://dsheiko.com --concurrency 4 --json report.json --html report.html
```

```
HTTP integrity
  ✗ https://dsheiko.com/pricing-old — Page returns 404

Internal links
  ✗ https://dsheiko.com/docs/getting-started — Broken internal link (404)
  ✗ https://dsheiko.com/docs/api#foobar — Anchor missing: #foobar

Images
  ✗ https://dsheiko.com/blog/post — <img src="undefined"> — likely a template bug

Performance
  Total transferred: 4.8 MB
  CSS: 82 KB
  JS: 640 KB
  Requests: 143
  Largest image: https://dsheiko.com/img/hero.jpg (1.1 MB)

38 pages crawled in 22.4s
Summary: 4 errors, 1 warning, 0 info
```

The process exits with code `1` when there is at least one `error`-level finding
(or a `warning` too, with `--fail-on warning`), which makes it a natural fit for a
post-deploy CI step.

## What it checks

1. **HTTP integrity** — every page returns 200, no unexpected 3xx redirects, no
   404/500, no circular redirects, HTTPS certificate errors, Content-Type sanity.
2. **Internal links** — every `<a href>` target exists and, when it points at a
   fragment (`/docs#installation`), that the target page actually has a matching
   `id`/`name`.
3. **External links** — every off-site `<a href>` is classified as OK, Redirected,
   Dead, Timeout or SSL error.
4. **Images** — every `<img>` returns 200, doesn't redirect excessively, and has a
   non-zero content length. Also flags `<img src="">` and `<img src="undefined">`.
5. **Video** — YouTube/Vimeo embeds and self-hosted `<video>`/`<source>` elements are
   checked for basic reachability.
6. **CSS** — every stylesheet loads, and `url(...)` references inside it (background
   images, `@font-face` sources) are checked too.
7. **JavaScript** — every script file loads, plus uncaught exceptions and console
   errors captured during the real page render are reported.
8. **Fonts** — preloaded `.woff`, `.woff2` and `.ttf` files return 200.
9. **Favicons & icons** — `favicon.ico`, `apple-touch-icon`, `manifest.webmanifest`
   and `mask-icon`, when referenced, all return 200.
10. **Open Graph assets** — `og:image` and `twitter:image` are checked to exist.
11. **Canonical URLs** — canonical tag exists, points at a working page, and isn't
    duplicated.
12. **Performance** — total transferred bytes, CSS/JS size, request count and the
    largest image are reported (informational, never fails the run).
13. **Other embedded resources** — PDFs, ZIPs, MP3s, MP4s, SVGs and iframes linked
    from a page are checked for reachability.

## How it works

The crawler drives a real, headless Chromium instance (via Puppeteer) starting from
`<url>` and follows same-origin `<a href>` links to discover the rest of the site.
Every check — including asset checks like images, fonts and stylesheets — is done
through the browser rather than a plain HTTP client, so redirects, TLS handling and
cert errors match what an actual visitor would see.

### Known limitations

- Video checks are reachability-only: the tool does not call YouTube's or Vimeo's
  oEmbed API, so it can't tell a deleted video apart from a private one, and it
  doesn't fetch thumbnails.
- CSS/font assets are discovered by parsing the stylesheet text for `url(...)`
  references. Assets that a browser would only fetch conditionally (e.g. a
  `@font-face` that's never actually used by visible text) may not be checked, since
  they wouldn't be loaded by a real visitor either.

## Development

```bash
npm install
npm test
```

Tests run against a local, in-process HTTP fixture server (see `test/fixtures/site`)
so no real network access is required.

## License

MIT
