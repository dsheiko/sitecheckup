"use strict";

const { isSameSite } = require( "../lib/urls" ),
      { formatBytes } = require( "../lib/format" );

// Byte budgets used to turn raw weights into actionable issues. Not user-configurable —
// same pragmatic-constant approach as classify.js's LOW_CONFIDENCE_STATUSES.
const LARGE_IMAGE_BYTES = 500 * 1024,
      LARGE_PAGE_BYTES = 3 * 1024 * 1024;

function bytesFromResponse( resp ) {
  const len = resp.headers && Number( resp.headers[ "content-length" ] );
  return Number.isFinite( len ) ? len : 0;
}

function computePerformance( pages, origin ) {
  const uniqueResources = new Map(),
        pageWeights = [],
        issues = [];

  let requestCount = 0,
      largestImage = null;

  for ( const [ pageUrl, record ] of pages ) {
    if ( record.error || !record.networkResponses ) { continue; }

    let pageBytes = 0,
        pageRequestCount = 0;

    for ( const resp of record.networkResponses ) {
      const size = bytesFromResponse( resp );

      requestCount++;
      pageRequestCount++;
      pageBytes += size;

      // A shared script/stylesheet/font gets downloaded once per crawled page, but it's
      // one resource on the real site — count its weight once, not once per page.
      if ( !uniqueResources.has( resp.url ) ) {
        uniqueResources.set( resp.url, { size, resourceType: resp.resourceType } );
      }

      if ( resp.resourceType === "image" && ( !largestImage || size > largestImage.bytes ) ) {
        largestImage = { url: resp.url, bytes: size };
      }

      if ( resp.resourceType === "image" && size > LARGE_IMAGE_BYTES ) {
        issues.push( {
          category: "performance",
          severity: "warning",
          page: pageUrl,
          target: resp.url,
          message: `Image is ${ formatBytes( size ) } — over the ${ formatBytes( LARGE_IMAGE_BYTES ) } threshold: ${ resp.url }`,
          confidence: "high",
          // The image itself can live on a third-party CDN or embed, unlike the page
          // that references it, which is always same-site by construction.
          scope: isSameSite( resp.url, origin ) ? "site" : "external",
          meta: { bytes: size },
        } );
      }
    }

    pageWeights.push( { page: pageUrl, bytes: pageBytes, requestCount: pageRequestCount } );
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

  for ( const pageWeight of pageWeights ) {
    if ( pageWeight.bytes > LARGE_PAGE_BYTES ) {
      issues.push( {
        category: "performance",
        severity: "warning",
        page: pageWeight.page,
        target: pageWeight.page,
        message: `Page weighs ${ formatBytes( pageWeight.bytes ) } — over the ${ formatBytes( LARGE_PAGE_BYTES ) } budget`,
        confidence: "high",
        scope: "site",
        meta: { bytes: pageWeight.bytes },
      } );
    }
  }

  const heaviestPage = pageWeights[ 0 ] || null,
        medianPageBytes = pageWeights.length
          ? pageWeights[ Math.floor( pageWeights.length / 2 ) ].bytes
          : 0;

  return {
    metrics: {
      totalBytes,
      cssBytes,
      jsBytes,
      // requestCount is every response seen across every page load (a shared script
      // counted once per page that loads it); uniqueRequestCount is the size of the
      // same deduplicated set totalBytes/cssBytes/jsBytes are built from. They measure
      // different things on purpose — this exposes both instead of leaving requestCount
      // looking like it should match the deduplicated byte totals.
      requestCount,
      uniqueRequestCount: uniqueResources.size,
      largestImage,
      medianPageBytes,
      heaviestPage,
      // Full per-page weight breakdown, already sorted heaviest-first, so a reader isn't
      // limited to just the single heaviestPage entry.
      pages: pageWeights,
    },
    issues,
  };
}

module.exports = computePerformance;
