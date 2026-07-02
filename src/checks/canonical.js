"use strict";

const { normalizeLink, isSameOrigin } = require( "../lib/urls" ),
      { isHtmlUrl, confidenceForStatus } = require( "../lib/classify" );

function checkCanonical( pages, origin ) {
  const issues = [];

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error || !record.canonicalLinks || !isHtmlUrl( pageUrl ) ) { continue; }

    const links = record.canonicalLinks;

    if ( links.length === 0 ) {
      issues.push( { category: "canonical", severity: "info", page: pageUrl, target: pageUrl, message: "No canonical URL declared", confidence: "high", meta: {} } );
      continue;
    }

    if ( links.length > 1 ) {
      issues.push( { category: "canonical", severity: "warning", page: pageUrl, target: pageUrl, message: `Duplicate canonical tags (${ links.length })`, confidence: "high", meta: { links } } );
    }

    const href = links[ 0 ];

    if ( !href ) {
      issues.push( { category: "canonical", severity: "error", page: pageUrl, target: pageUrl, message: "Canonical href is malformed", confidence: "high", meta: {} } );
      continue;
    }

    if ( !isSameOrigin( href, origin ) ) { continue; }

    const targetKey = normalizeLink( href ),
          targetRecord = pages.get( targetKey );

    if ( targetRecord && ( targetRecord.error || ( targetRecord.status && targetRecord.status !== 200 ) ) ) {
      issues.push( { category: "canonical", severity: "error", page: pageUrl, target: href, message: `Canonical points to a broken page (${ targetRecord.status || "unreachable" })`, confidence: confidenceForStatus( targetRecord.status ), meta: { status: targetRecord.status } } );
    }
  }

  return issues;
}

module.exports = checkCanonical;
