"use strict";

function bytesFromResponse( resp ) {
  const len = resp.headers && Number( resp.headers[ "content-length" ] );
  return Number.isFinite( len ) ? len : 0;
}

function computePerformance( pages ) {
  let totalBytes = 0,
      cssBytes = 0,
      jsBytes = 0,
      requestCount = 0,
      largestImage = null;

  for ( const [ , record ] of pages ) {
    if ( record.error || !record.networkResponses ) { continue; }

    for ( const resp of record.networkResponses ) {
      const size = bytesFromResponse( resp );

      requestCount++;
      totalBytes += size;

      if ( resp.resourceType === "stylesheet" ) { cssBytes += size; }
      if ( resp.resourceType === "script" ) { jsBytes += size; }
      if ( resp.resourceType === "image" && ( !largestImage || size > largestImage.bytes ) ) {
        largestImage = { url: resp.url, bytes: size };
      }
    }
  }

  return { totalBytes, cssBytes, jsBytes, requestCount, largestImage };
}

module.exports = computePerformance;
