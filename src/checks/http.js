"use strict";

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
        meta: { errorType },
      } );
      continue;
    }

    const { status, redirectChain, headers } = record;

    if ( status === 404 ) {
      issues.push( { category: "http", severity: "error", page: url, target: url, message: "Page returns 404", meta: { status } } );
    } else if ( status >= 500 ) {
      issues.push( { category: "http", severity: "error", page: url, target: url, message: `Page returns server error ${ status }`, meta: { status } } );
    } else if ( status >= 300 && status < 400 ) {
      issues.push( { category: "http", severity: "error", page: url, target: record.finalUrl, message: `Unexpected redirect (${ status }) to ${ record.finalUrl }`, meta: { status } } );
    } else if ( status !== 200 ) {
      issues.push( { category: "http", severity: "warning", page: url, target: url, message: `Unexpected status code ${ status }`, meta: { status } } );
    }

    const uniqueChain = new Set( redirectChain );
    if ( redirectChain.length > uniqueChain.size ) {
      issues.push( { category: "http", severity: "error", page: url, target: url, message: "Circular redirect detected", meta: { redirectChain } } );
    }

    const contentType = headers && headers[ "content-type" ];
    if ( status === 200 && contentType && !/text\/html/i.test( contentType ) ) {
      issues.push( { category: "http", severity: "warning", page: url, target: url, message: `Unexpected Content-Type "${ contentType }" for an HTML page`, meta: { contentType } } );
    }
  }

  return issues;
}

module.exports = checkHttp;
