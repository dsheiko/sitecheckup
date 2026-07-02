"use strict";

const http = require( "http" ),
      https = require( "https" ),
      { URL } = require( "url" ),
      { classifyNavigationError } = require( "./classify" );

// For fonts, PDFs, zips and similar "download, don't render" resource types, headless
// Chrome's page.goto() treats the response as a file download and aborts the navigation
// with net::ERR_ABORTED — even when the resource is perfectly reachable. That makes
// browserFetch (which drives a real page) unusable for checking whether these specific
// assets exist. This does a plain HTTP(S) request instead, so existence checks are
// unaffected by what the browser can or can't render inline.
const MAX_REDIRECTS = 20,
      USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        + "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function requestOnce( targetUrl, { timeoutMs, method } ) {
  return new Promise( ( resolve, reject ) => {
    let target;
    try { target = new URL( targetUrl ); } catch ( e ) { reject( e ); return; }

    const lib = target.protocol === "http:" ? http : https,
          req = lib.request( target, {
            method,
            timeout: timeoutMs,
            rejectUnauthorized: false,
            headers: { "User-Agent": USER_AGENT, "Accept": "*/*" },
          }, ( res ) => {
            res.resume();
            res.on( "error", () => {} );

            let securityDetails = null;
            if ( typeof res.socket.getPeerCertificate === "function" ) {
              const cert = res.socket.getPeerCertificate();
              if ( cert && Object.keys( cert ).length > 0 ) {
                securityDetails = {
                  protocol: res.socket.getProtocol ? res.socket.getProtocol() : null,
                  validFrom: cert.valid_from || null,
                  validTo: cert.valid_to || null,
                  issuer: cert.issuer ? ( cert.issuer.O || cert.issuer.CN || null ) : null,
                  subjectName: cert.subject ? cert.subject.CN || null : null,
                };
              }
            }

            resolve( { status: res.statusCode, headers: res.headers, securityDetails } );
          } );

    req.on( "timeout", () => req.destroy( new Error( `Navigation timeout of ${ timeoutMs } ms exceeded` ) ) );
    req.on( "error", reject );
    req.end();
  } );
}

async function performFetch( url, timeoutMs ) {
  const redirectChain = [];
  let currentUrl = url,
      method = "HEAD";

  for ( let hop = 0; hop <= MAX_REDIRECTS; hop++ ) {
    let result;
    try {
      result = await requestOnce( currentUrl, { timeoutMs, method } );
    } catch ( e ) {
      if ( method === "HEAD" ) { method = "GET"; hop--; continue; }
      return {
        url, ok: false, status: null, error: e.message, errorType: classifyNavigationError( e.message ),
        redirectChain, redirected: redirectChain.length > 0,
      };
    }

    const { status, headers, securityDetails } = result;

    if ( status >= 300 && status < 400 && headers.location ) {
      redirectChain.push( currentUrl );
      try { currentUrl = new URL( headers.location, currentUrl ).href; } catch ( e ) { break; }
      continue;
    }

    // Some servers reject HEAD outright (405/501) or only apply certain rules to GET.
    if ( ( status === 405 || status === 501 ) && method === "HEAD" ) {
      method = "GET";
      continue;
    }

    return {
      url,
      ok: status >= 200 && status < 400,
      status,
      headers,
      redirectChain,
      redirected: redirectChain.length > 0,
      finalUrl: currentUrl,
      securityDetails,
      error: null,
      errorType: null,
    };
  }

  return {
    url, ok: false, status: null, error: "Too many redirects", errorType: "circular",
    redirectChain, redirected: true,
  };
}

async function httpFetch( pagePool, url, options = {} ) {
  const { timeoutMs = 15000 } = options;
  return pagePool.withSlot( () => performFetch( url, timeoutMs ), url );
}

module.exports = httpFetch;
