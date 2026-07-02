"use strict";

const browserFetch = require( "../lib/browserFetch" ),
      httpFetch = require( "../lib/httpFetch" ),
      { EMBED_EXT, confidenceForStatus } = require( "../lib/classify" );

const YOUTUBE_RE = /(^|\.)youtube\.com$|(^|\.)youtu\.be$/i,
      VIMEO_RE = /(^|\.)vimeo\.com$/i;

function isVideoProvider( url ) {
  try {
    const hostname = new URL( url ).hostname;
    return YOUTUBE_RE.test( hostname ) || VIMEO_RE.test( hostname );
  } catch ( e ) {
    return false;
  }
}

async function checkEmbeds( pages, pagePool, opts = {} ) {
  const { timeoutMs = 15000 } = opts,
        issues = [],
        // Direct file links (pdf/zip/mp3/...) are download-oriented — servers commonly send
        // them as application/octet-stream or with Content-Disposition: attachment, which
        // makes headless Chrome abort navigation the same way it does for fonts. Iframe
        // embeds are full pages, so they're checked with a real browser for an accurate read.
        fileTargets = new Map(),
        iframeTargets = new Map();

  const addTarget = ( map, url, pageUrl ) => {
    if ( !map.has( url ) ) { map.set( url, [] ); }
    map.get( url ).push( pageUrl );
  };

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error ) { continue; }

    for ( const link of record.links || [] ) {
      if ( link.resolved && EMBED_EXT.test( link.resolved ) ) { addTarget( fileTargets, link.resolved, pageUrl ); }
    }

    for ( const src of record.iframes || [] ) {
      if ( !isVideoProvider( src ) ) { addTarget( iframeTargets, src, pageUrl ); }
    }
  }

  const checkWith = ( fetcher, fetchOpts ) => async ( [ url, referencingPages ] ) => {
    const result = await fetcher( pagePool, url, fetchOpts );
    if ( !result.ok ) {
      for ( const pageUrl of referencingPages ) {
        issues.push( { category: "embeds", severity: "error", page: pageUrl, target: url, message: `Embedded resource unreachable: ${ result.status || result.error }`, confidence: confidenceForStatus( result.status ), meta: { status: result.status } } );
      }
    }
  };

  await Promise.all( [
    ...Array.from( fileTargets.entries() ).map( checkWith( httpFetch, { timeoutMs } ) ),
    ...Array.from( iframeTargets.entries() ).map( checkWith( browserFetch, { timeoutMs, waitUntil: "domcontentloaded", blockSubresources: true } ) ),
  ] );

  return issues;
}

module.exports = checkEmbeds;
