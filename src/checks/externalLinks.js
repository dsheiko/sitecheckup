"use strict";

const httpFetch = require( "../lib/httpFetch" ),
      browserFetch = require( "../lib/browserFetch" ),
      { isSameOrigin, isHttpUrl, hostnameOf, isSameSite } = require( "../lib/urls" ),
      { confidenceForStatus } = require( "../lib/classify" );

const NON_NAVIGATIONAL = /^(mailto:|tel:|javascript:|#)/i,

      // Domains that permanently forward to a new domain after a rebrand — not a broken
      // link, just an extra hop through the old name. Requires the destination to match
      // exactly, since a redirect to somewhere else (e.g. a dead domain resold and
      // parked) is still worth flagging as a real problem.
      KNOWN_DOMAIN_REBRANDS = {
        "twitter.com": "x.com",
        "oculus.com": "meta.com",
      },

      // Link-shortener domains that redirect to an arbitrary destination by design —
      // there's no fixed "new domain" to check against, the redirect itself is the point.
      KNOWN_SHORTENER_DOMAINS = new Set( [ "t.co", "bit.ly", "tinyurl.com", "lnkd.in", "amzn.to", "ow.ly", "buff.ly", "youtu.be" ] ),

      // True when a redirect only normalizes the host (bare domain <-> www, since
      // hostnameOf() already strips "www.") and/or the protocol (http -> https), with the
      // path and query left untouched. That's a deliberate, universal server config, not
      // a stale link — flagging it as a warning would fire on nearly every site audited,
      // since almost every domain redirects one of these ways.
      isHostNormalization = ( url, finalUrl ) => {
        try {
          const from = new URL( url ),
                to = new URL( finalUrl );
          return hostnameOf( url ) === hostnameOf( finalUrl ) && from.pathname === to.pathname && from.search === to.search;
        } catch ( e ) {
          return false;
        }
      },

      describeRedirect = ( url, result ) => {
        const fromHost = hostnameOf( url ),
              toHost = hostnameOf( result.finalUrl );

        if ( fromHost && KNOWN_DOMAIN_REBRANDS[ fromHost ] === toHost ) {
          return { severity: "info", message: `Link points at ${ fromHost }, which now redirects to ${ toHost } — still works, just outdated` };
        }

        if ( fromHost && KNOWN_SHORTENER_DOMAINS.has( fromHost ) ) {
          return { severity: "info", message: `Link uses the ${ fromHost } short-link redirect to ${ result.finalUrl } — expected behavior, not a broken link` };
        }

        if ( isHostNormalization( url, result.finalUrl ) ) {
          return { severity: "info", message: `Redirects to ${ result.finalUrl } — same page, just normalizing the domain/protocol, not a broken link` };
        }

        const hops = result.redirectChain.length > 1 ? ` (${ result.redirectChain.length } hops)` : "";
        return { severity: "warning", message: `Redirects to ${ result.finalUrl }${ hops }` };
      };

async function checkExternalLinks( pages, origin, pagePool, opts = {} ) {
  const { timeoutMs = 15000 } = opts,
        issues = [],
        targets = new Map();

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error || !record.links ) { continue; }
    for ( const link of record.links ) {
      const raw = link.raw || "";
      if ( !raw || NON_NAVIGATIONAL.test( raw ) ) { continue; }
      if ( !link.resolved || !isHttpUrl( link.resolved ) ) { continue; }
      if ( isSameOrigin( link.resolved, origin ) ) { continue; }
      if ( !targets.has( link.resolved ) ) { targets.set( link.resolved, { pages: [], text: link.text, html: link.html } ); }
      targets.get( link.resolved ).pages.push( pageUrl );
    }
  }

  await Promise.all( Array.from( targets.entries() ).map( async ( [ url, { pages: referencingPages, text, html } ] ) => {
    let result = await httpFetch( pagePool, url, { timeoutMs } );

    // A plain HTTP request gets bot-blocked (social platforms rejecting non-browser
    // clients) or protocol-mismatched (some CDNs mishandle certain HTTP clients) on sites
    // that load fine for a real visitor. Before calling it dead, confirm with an actual
    // browser navigation — this only runs for links httpFetch already flagged as broken,
    // so it doesn't add browser overhead to the common case.
    if ( !result.ok ) {
      const browserResult = await browserFetch( pagePool, url, { timeoutMs, waitUntil: "domcontentloaded", blockSubresources: true } );
      if ( browserResult.ok ) { result = browserResult; }
    }

    let classification;
    if ( result.ok && !result.redirected ) {
      classification = "OK";
    } else if ( result.ok && result.redirected ) {
      classification = "Redirected";
    } else if ( result.status === 999 ) {
      // LinkedIn (and a few other sites) return 999 specifically to block automated
      // clients — it says nothing about whether the page actually exists.
      classification = "Blocked (bot protection)";
    } else if ( result.status === 401 || result.status === 403 ) {
      // A generic client-blocked response. Often a WAF/anti-bot check rather than a
      // genuinely missing page, so it's surfaced separately from confirmed-dead links.
      classification = "Forbidden (may be bot-blocked, verify manually)";
    } else if ( result.errorType === "timeout" ) {
      classification = "Timeout";
    } else if ( result.errorType === "ssl" ) {
      classification = "SSL error";
    } else {
      classification = "Dead";
    }

    if ( classification === "OK" ) { return; }

    const redirectInfo = classification === "Redirected" ? describeRedirect( url, result ) : null,

          severity = redirectInfo
            ? redirectInfo.severity
            : classification === "Dead" || classification === "Timeout" || classification === "SSL error"
              ? "error"
              : "warning",

          confidence = classification === "Blocked (bot protection)" || classification === "Forbidden (may be bot-blocked, verify manually)"
            ? "low"
            : confidenceForStatus( result.status ),

          message = redirectInfo
            ? redirectInfo.message
            : `${ classification }: ${ url }${ result.error ? ` (${ result.error })` : "" }`,

          // A link to crytek.com from a page crawled as www.crytek.com (or to a
          // subdomain) is a different origin, so it still runs through this network
          // check — but it's the same site, and a defect there is self-inflicted rather
          // than someone else's problem going stale.
          scope = isSameSite( url, origin ) ? "site" : "external";

    for ( const pageUrl of referencingPages ) {
      issues.push( {
        category: "external-links",
        severity,
        page: pageUrl,
        target: url,
        message,
        confidence,
        scope,
        meta: { classification, status: result.status, snippet: text, html },
      } );
    }
  } ) );

  return issues;
}

module.exports = checkExternalLinks;
