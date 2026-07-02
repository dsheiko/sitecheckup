"use strict";

const browserFetch = require( "../lib/browserFetch" ),
      { confidenceForStatus } = require( "../lib/classify" );

const OG_FIELDS = [
  { field: "ogImage", label: "og:image" },
  { field: "twitterImage", label: "twitter:image" },
];

async function checkOpenGraph( pages, pagePool, opts = {} ) {
  const { timeoutMs = 15000 } = opts,
        issues = [],
        targets = new Map();

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error ) { continue; }

    for ( const { field, label } of OG_FIELDS ) {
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
        issues.push( { category: "opengraph", severity: "error", page: pageUrl, target: url, message: `${ label } does not exist: ${ result.status || result.error }`, confidence: confidenceForStatus( result.status ), meta: { status: result.status } } );
      }
    }
  } ) );

  return issues;
}

module.exports = checkOpenGraph;
