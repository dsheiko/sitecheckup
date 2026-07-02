"use strict";

const { classifyNavigationError } = require( "./classify" );

async function browserFetch( pagePool, url, options = {} ) {
  const { timeoutMs = 15000, waitUntil = "domcontentloaded", blockSubresources = true } = options;

  return pagePool.withPage( async ( page ) => {
    if ( blockSubresources ) {
      await page.setRequestInterception( true );
      page.on( "request", ( req ) => {
        if ( req.isNavigationRequest() ) {
          req.continue();
        } else {
          req.abort().catch( () => {} );
        }
      } );
    }

    try {
      const response = await page.goto( url, { timeout: timeoutMs, waitUntil } );

      if ( !response ) {
        return { url, ok: false, status: null, error: "No response received", errorType: "dead", redirectChain: [], redirected: false };
      }

      const request = response.request(),
            redirectChain = request.redirectChain().map( ( r ) => r.url() ),
            securityDetails = response.securityDetails(),
            status = response.status();

      return {
        url,
        ok: status >= 200 && status < 400,
        status,
        headers: response.headers(),
        redirectChain,
        redirected: redirectChain.length > 0,
        finalUrl: response.url(),
        securityDetails: securityDetails ? {
          protocol: securityDetails.protocol(),
          validFrom: securityDetails.validFrom(),
          validTo: securityDetails.validTo(),
          issuer: securityDetails.issuer(),
          subjectName: securityDetails.subjectName(),
        } : null,
        error: null,
        errorType: null,
      };
    } catch ( e ) {
      return {
        url,
        ok: false,
        status: null,
        error: e.message,
        errorType: classifyNavigationError( e.message ),
        redirectChain: [],
        redirected: false,
      };
    }
  }, url );
}

module.exports = browserFetch;
