"use strict";

const httpFetch = require( "../lib/httpFetch" ),
      { confidenceForStatus } = require( "../lib/classify" );

async function checkFonts( pages, pagePool, opts = {} ) {
  const { timeoutMs = 15000 } = opts,
        issues = [],
        targets = new Map();

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error ) { continue; }
    for ( const src of record.preloadFonts || [] ) {
      if ( !targets.has( src ) ) { targets.set( src, [] ); }
      targets.get( src ).push( pageUrl );
    }
  }

  await Promise.all( Array.from( targets.entries() ).map( async ( [ url, referencingPages ] ) => {
    const result = await httpFetch( pagePool, url, { timeoutMs } );
    if ( !result.ok ) {
      for ( const pageUrl of referencingPages ) {
        issues.push( { category: "fonts", severity: "error", page: pageUrl, target: url, message: `Font failed to load: ${ result.status || result.error }`, confidence: confidenceForStatus( result.status ), meta: { status: result.status } } );
      }
    }
  } ) );

  return issues;
}

module.exports = checkFonts;
