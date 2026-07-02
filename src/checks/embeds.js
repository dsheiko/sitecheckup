"use strict";

const browserFetch = require( "../lib/browserFetch" ),
      { EMBED_EXT } = require( "../lib/classify" );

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
        targets = new Map();

  const addTarget = ( url, pageUrl ) => {
    if ( !targets.has( url ) ) { targets.set( url, [] ); }
    targets.get( url ).push( pageUrl );
  };

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error ) { continue; }

    for ( const link of record.links || [] ) {
      if ( link.resolved && EMBED_EXT.test( link.resolved ) ) { addTarget( link.resolved, pageUrl ); }
    }

    for ( const src of record.iframes || [] ) {
      if ( !isVideoProvider( src ) ) { addTarget( src, pageUrl ); }
    }
  }

  await Promise.all( Array.from( targets.entries() ).map( async ( [ url, referencingPages ] ) => {
    const result = await browserFetch( pagePool, url, { timeoutMs, waitUntil: "domcontentloaded", blockSubresources: true } );
    if ( !result.ok ) {
      for ( const pageUrl of referencingPages ) {
        issues.push( { category: "embeds", severity: "error", page: pageUrl, target: url, message: `Embedded resource unreachable: ${ result.status || result.error }`, meta: { status: result.status } } );
      }
    }
  } ) );

  return issues;
}

module.exports = checkEmbeds;
