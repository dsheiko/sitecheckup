"use strict";

const browserFetch = require( "../lib/browserFetch" ),
      { confidenceForStatus } = require( "../lib/classify" );

const YOUTUBE_RE = /(^|\.)youtube\.com$|(^|\.)youtu\.be$/i,
      VIMEO_RE = /(^|\.)vimeo\.com$/i;

function classifyVideoUrl( url ) {
  try {
    const hostname = new URL( url ).hostname;
    if ( YOUTUBE_RE.test( hostname ) ) { return "YouTube"; }
    if ( VIMEO_RE.test( hostname ) ) { return "Vimeo"; }
  } catch ( e ) { /* ignore malformed */ }
  return null;
}

async function checkVideo( pages, pagePool, opts = {} ) {
  const { timeoutMs = 15000 } = opts,
        issues = [],
        targets = new Map();

  const addTarget = ( url, pageUrl, kind ) => {
    if ( !targets.has( url ) ) { targets.set( url, { pages: [], kind } ); }
    targets.get( url ).pages.push( pageUrl );
  };

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error ) { continue; }

    for ( const src of record.iframes || [] ) {
      const provider = classifyVideoUrl( src );
      if ( provider ) { addTarget( src, pageUrl, provider ); }
    }

    for ( const src of record.selfHostedVideos || [] ) {
      addTarget( src, pageUrl, "self-hosted" );
    }
  }

  await Promise.all( Array.from( targets.entries() ).map( async ( [ url, { pages: referencingPages, kind } ] ) => {
    const result = await browserFetch( pagePool, url, { timeoutMs, waitUntil: "domcontentloaded", blockSubresources: true } );

    if ( !result.ok ) {
      for ( const pageUrl of referencingPages ) {
        issues.push( {
          category: "video",
          severity: "error",
          page: pageUrl,
          target: url,
          message: `${ kind } video unreachable: ${ result.status || result.error }`,
          confidence: confidenceForStatus( result.status ),
          meta: { kind, status: result.status },
        } );
      }
    }
  } ) );

  return issues;
}

module.exports = checkVideo;
