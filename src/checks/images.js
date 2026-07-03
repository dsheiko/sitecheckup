"use strict";

const httpFetch = require( "../lib/httpFetch" ),
      { isHttpUrl } = require( "../lib/urls" ),
      { confidenceForStatus } = require( "../lib/classify" );

async function checkImages( pages, pagePool, opts = {} ) {
  const { timeoutMs = 15000 } = opts,
        issues = [],
        targets = new Map();

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error || !record.images ) { continue; }

    for ( const img of record.images ) {
      const raw = img.raw;

      if ( raw == null || raw.trim() === "" ) {
        issues.push( { category: "images", severity: "error", page: pageUrl, target: "(empty)", message: `<img src=""> — empty image src`, confidence: "high", meta: {} } );
        continue;
      }

      if ( raw.trim().toLowerCase() === "undefined" ) {
        issues.push( { category: "images", severity: "error", page: pageUrl, target: raw, message: `<img src="undefined"> — likely a template bug`, confidence: "high", meta: {} } );
        continue;
      }

      if ( !img.resolved ) {
        issues.push( { category: "images", severity: "error", page: pageUrl, target: raw, message: `Malformed image URL: ${ raw }`, confidence: "high", meta: {} } );
        continue;
      }

      // data:/blob: images are embedded inline, not fetched over the network — there's
      // nothing to request, so skip them instead of feeding them to httpFetch (which
      // throws trying to open an HTTP connection to a data URI).
      if ( !isHttpUrl( img.resolved ) ) { continue; }

      if ( !targets.has( img.resolved ) ) { targets.set( img.resolved, [] ); }
      targets.get( img.resolved ).push( pageUrl );
    }
  }

  await Promise.all( Array.from( targets.entries() ).map( async ( [ url, referencingPages ] ) => {
    const result = await httpFetch( pagePool, url, { timeoutMs } );

    for ( const pageUrl of referencingPages ) {
      if ( !result.ok ) {
        issues.push( { category: "images", severity: "error", page: pageUrl, target: url, message: `Image failed to load: ${ result.status || result.error }`, confidence: confidenceForStatus( result.status ), meta: { status: result.status } } );
        continue;
      }

      if ( result.redirectChain.length > 1 ) {
        issues.push( { category: "images", severity: "warning", page: pageUrl, target: url, message: `Image redirects ${ result.redirectChain.length } times before loading`, confidence: "high", meta: { redirectChain: result.redirectChain } } );
      }

      const contentLength = result.headers && Number( result.headers[ "content-length" ] );
      if ( contentLength === 0 ) {
        issues.push( { category: "images", severity: "error", page: pageUrl, target: url, message: "Image has zero content-length", confidence: "high", meta: {} } );
      }
    }
  } ) );

  return issues;
}

module.exports = checkImages;
