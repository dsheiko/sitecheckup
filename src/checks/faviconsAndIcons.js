"use strict";

const browserFetch = require( "../lib/browserFetch" ),
      { confidenceForStatus } = require( "../lib/classify" );

const ICON_FIELDS = [
  { field: "favicon", label: "favicon" },
  { field: "appleTouchIcon", label: "apple-touch-icon" },
  { field: "manifest", label: "manifest" },
  { field: "maskIcon", label: "mask-icon" },
];

async function checkFaviconsAndIcons( pages, pagePool, opts = {} ) {
  const { timeoutMs = 15000 } = opts,
        issues = [],
        targets = new Map();

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error ) { continue; }

    for ( const { field, label } of ICON_FIELDS ) {
      const url = record[ field ];
      if ( !url ) { continue; }
      if ( !targets.has( url ) ) { targets.set( url, { pages: [], label } ); }
      targets.get( url ).pages.push( pageUrl );
    }
  }

  await Promise.all( Array.from( targets.entries() ).map( async ( [ url, { pages: referencingPages, label } ] ) => {
    const result = await browserFetch( pagePool, url, { timeoutMs, waitUntil: "domcontentloaded", blockSubresources: true } );
    if ( !result.ok ) {
      for ( const pageUrl of referencingPages ) {
        issues.push( { category: "icons", severity: "error", page: pageUrl, target: url, message: `${ label } failed to load: ${ result.status || result.error }`, confidence: confidenceForStatus( result.status ), meta: { status: result.status } } );
      }
    }
  } ) );

  return issues;
}

module.exports = checkFaviconsAndIcons;
