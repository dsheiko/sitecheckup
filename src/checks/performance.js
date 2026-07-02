"use strict";

function bytesFromResponse( resp ) {
  const len = resp.headers && Number( resp.headers[ "content-length" ] );
  return Number.isFinite( len ) ? len : 0;
}

function computePerformance( pages ) {
  const uniqueResources = new Map(),
        pageWeights = [];

  let requestCount = 0,
      largestImage = null;

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error || !record.networkResponses ) { continue; }

    let pageBytes = 0;

    for ( const resp of record.networkResponses ) {
      const size = bytesFromResponse( resp );

      requestCount++;
      pageBytes += size;

      // A shared script/stylesheet/font gets downloaded once per crawled page, but it's
      // one resource on the real site — count its weight once, not once per page.
      if ( !uniqueResources.has( resp.url ) ) {
        uniqueResources.set( resp.url, { size, resourceType: resp.resourceType } );
      }

      if ( resp.resourceType === "image" && ( !largestImage || size > largestImage.bytes ) ) {
        largestImage = { url: resp.url, bytes: size };
      }
    }

    pageWeights.push( { page: pageUrl, bytes: pageBytes } );
  }

  let totalBytes = 0,
      cssBytes = 0,
      jsBytes = 0;

  for ( const { size, resourceType } of uniqueResources.values() ) {
    totalBytes += size;
    if ( resourceType === "stylesheet" ) { cssBytes += size; }
    if ( resourceType === "script" ) { jsBytes += size; }
  }

  pageWeights.sort( ( a, b ) => b.bytes - a.bytes );
  const heaviestPage = pageWeights[ 0 ] || null,
        medianPageBytes = pageWeights.length
          ? pageWeights[ Math.floor( pageWeights.length / 2 ) ].bytes
          : 0;

  return {
    totalBytes,
    cssBytes,
    jsBytes,
    requestCount,
    largestImage,
    medianPageBytes,
    heaviestPage,
  };
}

module.exports = computePerformance;
