"use strict";

const browserFetch = require( "../lib/browserFetch" ),
      httpFetch = require( "../lib/httpFetch" ),
      { confidenceForStatus } = require( "../lib/classify" );

async function fetchCssText( pagePool, url, timeoutMs ) {
  return pagePool.withPage( async ( page ) => {
    try {
      const response = await page.goto( url, { timeout: timeoutMs, waitUntil: "domcontentloaded" } );
      if ( !response ) { return { ok: false, status: null, text: null, error: "No response" }; }
      const status = response.status();
      if ( status < 200 || status >= 400 ) { return { ok: false, status, text: null, error: null }; }
      const text = await page.evaluate( () => document.body ? document.body.innerText : "" );
      return { ok: true, status, text, error: null };
    } catch ( e ) {
      return { ok: false, status: null, text: null, error: e.message };
    }
  }, url );
}

function extractUrls( cssText, baseUrl ) {
  const urls = [],
        re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
  let match;

  while ( ( match = re.exec( cssText ) ) !== null ) {
    const raw = match[ 2 ].trim();
    if ( !raw || raw.startsWith( "data:" ) ) { continue; }
    try { urls.push( new URL( raw, baseUrl ).href ); } catch ( e ) { /* skip malformed */ }
  }

  return urls;
}

async function checkCss( pages, pagePool, opts = {} ) {
  const { timeoutMs = 15000 } = opts,
        issues = [],
        stylesheetPages = new Map(),
        referencedAssets = new Map();

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error ) { continue; }
    for ( const href of record.stylesheets || [] ) {
      if ( !stylesheetPages.has( href ) ) { stylesheetPages.set( href, [] ); }
      stylesheetPages.get( href ).push( pageUrl );
    }
  }

  await Promise.all( Array.from( stylesheetPages.entries() ).map( async ( [ cssUrl, referencingPages ] ) => {
    const result = await fetchCssText( pagePool, cssUrl, timeoutMs );

    if ( !result.ok ) {
      for ( const pageUrl of referencingPages ) {
        issues.push( { category: "css", severity: "error", page: pageUrl, target: cssUrl, message: `Stylesheet failed to load: ${ result.status || result.error }`, confidence: confidenceForStatus( result.status ), meta: { status: result.status } } );
      }
      return;
    }

    if ( !result.text ) { return; }

    for ( const assetUrl of extractUrls( result.text, cssUrl ) ) {
      if ( !referencedAssets.has( assetUrl ) ) { referencedAssets.set( assetUrl, { cssUrl, pages: referencingPages } ); }
    }
  } ) );

  await Promise.all( Array.from( referencedAssets.entries() ).map( async ( [ assetUrl, { cssUrl, pages: referencingPages } ] ) => {
    // Not browserFetch: fonts referenced via @font-face have no browser-native viewer, so
    // headless Chrome treats navigating to them as a download and aborts — a plain HTTP
    // request avoids that false "missing asset" entirely.
    const result = await httpFetch( pagePool, assetUrl, { timeoutMs } );

    if ( !result.ok ) {
      for ( const pageUrl of referencingPages ) {
        issues.push( { category: "css", severity: "error", page: pageUrl, target: assetUrl, message: `Stylesheet ${ cssUrl } references missing asset: ${ assetUrl }`, confidence: confidenceForStatus( result.status ), meta: { status: result.status } } );
      }
    }
  } ) );

  return issues;
}

module.exports = checkCss;
