"use strict";

const browserFetch = require( "../lib/browserFetch" ),
      { confidenceForStatus } = require( "../lib/classify" );

const CRITICAL_JS_ERROR = /Uncaught (ReferenceError|TypeError|SyntaxError)|Failed to fetch|Unexpected token/i;

async function checkJavaScript( pages, pagePool, opts = {} ) {
  const { timeoutMs = 15000 } = opts,
        issues = [],
        targets = new Map();

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error ) { continue; }

    for ( const src of record.scripts || [] ) {
      if ( !targets.has( src ) ) { targets.set( src, [] ); }
      targets.get( src ).push( pageUrl );
    }

    for ( const message of [ ...( record.pageErrors || [] ), ...( record.consoleErrors || [] ) ] ) {
      issues.push( {
        category: "javascript",
        severity: CRITICAL_JS_ERROR.test( message ) ? "error" : "warning",
        page: pageUrl,
        target: pageUrl,
        message: `Console error: ${ message }`,
        confidence: "high",
        meta: {},
      } );
    }
  }

  await Promise.all( Array.from( targets.entries() ).map( async ( [ url, referencingPages ] ) => {
    const result = await browserFetch( pagePool, url, { timeoutMs, waitUntil: "domcontentloaded", blockSubresources: true } );
    if ( !result.ok ) {
      for ( const pageUrl of referencingPages ) {
        issues.push( { category: "javascript", severity: "error", page: pageUrl, target: url, message: `Script failed to load: ${ result.status || result.error }`, confidence: confidenceForStatus( result.status ), meta: { status: result.status } } );
      }
    }
  } ) );

  return issues;
}

module.exports = checkJavaScript;
