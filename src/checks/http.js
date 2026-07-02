"use strict";

const { isHtmlUrl, confidenceForStatus } = require( "../lib/classify" );

function checkHttp( pages ) {
  const issues = [];

  for ( const [ url, record ] of pages ) {
    if ( record.error ) {
      const errorType = /ERR_CERT|ERR_SSL|SSL_PROTOCOL_ERROR/i.test( record.error )
        ? "ssl"
        : /timeout/i.test( record.error )
          ? "timeout"
          : "dead";

      issues.push( {
        category: "http",
        severity: "error",
        page: url,
        target: url,
        message: errorType === "ssl"
          ? `HTTPS certificate error: ${ record.error }`
          : `Page failed to load: ${ record.error }`,
        confidence: "high",
        meta: { errorType },
      } );
      continue;
    }

    const { status, redirectChain, headers } = record;

    if ( status === 404 ) {
      issues.push( { category: "http", severity: "error", page: url, target: url, message: "Page returns 404", confidence: "high", meta: { status } } );
    } else if ( status >= 500 ) {
      issues.push( { category: "http", severity: "error", page: url, target: url, message: `Page returns server error ${ status }`, confidence: "high", meta: { status } } );
    } else if ( status >= 300 && status < 400 ) {
      issues.push( { category: "http", severity: "error", page: url, target: record.finalUrl, message: `Unexpected redirect (${ status }) to ${ record.finalUrl }`, confidence: "high", meta: { status } } );
    } else if ( status !== 200 ) {
      issues.push( { category: "http", severity: "warning", page: url, target: url, message: `Unexpected status code ${ status }`, confidence: confidenceForStatus( status ), meta: { status } } );
    }

    const uniqueChain = new Set( redirectChain );
    if ( redirectChain.length > uniqueChain.size ) {
      issues.push( { category: "http", severity: "error", page: url, target: url, message: "Circular redirect detected", confidence: "high", meta: { redirectChain } } );
    }

    // Only pages expected to be HTML (by extension) get flagged for a non-HTML
    // Content-Type — feeds, sitemaps and similar are non-HTML on purpose.
    const contentType = headers && headers[ "content-type" ];
    if ( status === 200 && contentType && isHtmlUrl( url ) && !/text\/html/i.test( contentType ) ) {
      issues.push( { category: "http", severity: "warning", page: url, target: url, message: `Unexpected Content-Type "${ contentType }" for an HTML page`, confidence: "high", meta: { contentType } } );
    }
  }

  return issues;
}

module.exports = checkHttp;
