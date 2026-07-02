"use strict";

const browserFetch = require( "../lib/browserFetch" ),
      { isSameOrigin, isHttpUrl } = require( "../lib/urls" ),
      { confidenceForStatus } = require( "../lib/classify" );

const NON_NAVIGATIONAL = /^(mailto:|tel:|javascript:|#)/i;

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
    const result = await browserFetch( pagePool, url, { timeoutMs, waitUntil: "domcontentloaded", blockSubresources: true } );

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

    const severity = classification === "Dead" || classification === "Timeout" || classification === "SSL error"
            ? "error"
            : "warning",
          confidence = classification === "Blocked (bot protection)" || classification === "Forbidden (may be bot-blocked, verify manually)"
            ? "low"
            : confidenceForStatus( result.status );

    for ( const pageUrl of referencingPages ) {
      issues.push( {
        category: "external-links",
        severity,
        page: pageUrl,
        target: url,
        message: `${ classification }: ${ url }${ result.error ? ` (${ result.error })` : "" }`,
        confidence,
        meta: { classification, status: result.status, snippet: text, html },
      } );
    }
  } ) );

  return issues;
}

module.exports = checkExternalLinks;
