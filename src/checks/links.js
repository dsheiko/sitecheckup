"use strict";

const { normalizeLink, getFragment, isSameOrigin, isHttpUrl } = require( "../lib/urls" ),
      { confidenceForStatus } = require( "../lib/classify" );

const NON_NAVIGATIONAL = /^(mailto:|tel:|javascript:|#)/i;

function checkLinks( pages, origin ) {
  const issues = [],
        seenPairs = new Set();

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error || !record.links ) { continue; }

    for ( const link of record.links ) {
      const raw = link.raw || "";

      if ( !raw || NON_NAVIGATIONAL.test( raw ) ) { continue; }

      if ( !link.resolved ) {
        issues.push( { category: "links", severity: "error", page: pageUrl, target: raw, message: `Malformed URL: ${ raw }`, confidence: "high", scope: "site", meta: { snippet: link.text, html: link.html } } );
        continue;
      }

      if ( !isHttpUrl( link.resolved ) || !isSameOrigin( link.resolved, origin ) ) { continue; }

      const dedupeKey = `${ pageUrl }|${ link.resolved }`;
      if ( seenPairs.has( dedupeKey ) ) { continue; }
      seenPairs.add( dedupeKey );

      const targetKey = normalizeLink( link.resolved ),
            fragment = getFragment( link.resolved ),
            targetRecord = pages.get( targetKey );

      if ( !targetRecord ) { continue; }

      if ( targetRecord.error || ( targetRecord.status && targetRecord.status !== 200 ) ) {
        const label = targetRecord.status || "unreachable";
        issues.push( {
          category: "links",
          severity: "error",
          page: pageUrl,
          target: targetKey,
          message: `Broken internal link (${ label })`,
          confidence: confidenceForStatus( targetRecord.status ),
          scope: "site",
          meta: { status: targetRecord.status, snippet: link.text, html: link.html },
        } );
        continue;
      }

      if ( fragment && targetRecord.anchorIds && !targetRecord.anchorIds.includes( fragment ) ) {
        issues.push( {
          category: "links",
          severity: "error",
          page: pageUrl,
          target: `${ targetKey }#${ fragment }`,
          message: `Anchor missing: #${ fragment }`,
          confidence: "high",
          scope: "site",
          meta: { fragment, snippet: link.text, html: link.html },
        } );
      }
    }
  }

  return issues;
}

module.exports = checkLinks;
