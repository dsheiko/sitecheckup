"use strict";

const browserFetch = require( "../lib/browserFetch" ),
      { isSameOrigin, isHttpUrl } = require( "../lib/urls" );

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
      if ( !targets.has( link.resolved ) ) { targets.set( link.resolved, [] ); }
      targets.get( link.resolved ).push( pageUrl );
    }
  }

  await Promise.all( Array.from( targets.entries() ).map( async ( [ url, referencingPages ] ) => {
    const result = await browserFetch( pagePool, url, { timeoutMs, waitUntil: "domcontentloaded", blockSubresources: true } );

    let classification;
    if ( result.ok && !result.redirected ) {
      classification = "OK";
    } else if ( result.ok && result.redirected ) {
      classification = "Redirected";
    } else if ( result.errorType === "timeout" ) {
      classification = "Timeout";
    } else if ( result.errorType === "ssl" ) {
      classification = "SSL error";
    } else {
      classification = "Dead";
    }

    if ( classification === "OK" ) { return; }

    const severity = classification === "Redirected" ? "warning" : "error";
    for ( const pageUrl of referencingPages ) {
      issues.push( {
        category: "external-links",
        severity,
        page: pageUrl,
        target: url,
        message: `${ classification }: ${ url }${ result.error ? ` (${ result.error })` : "" }`,
        meta: { classification, status: result.status },
      } );
    }
  } ) );

  return issues;
}

module.exports = checkExternalLinks;
