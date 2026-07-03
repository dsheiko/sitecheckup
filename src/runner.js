"use strict";

const { crawlSite } = require( "./crawler" ),
      PagePool = require( "./lib/pagePool" ),
      checkHttp = require( "./checks/http" ),
      checkLinks = require( "./checks/links" ),
      checkExternalLinks = require( "./checks/externalLinks" ),
      checkImages = require( "./checks/images" ),
      checkVideo = require( "./checks/video" ),
      checkCss = require( "./checks/css" ),
      checkJavaScript = require( "./checks/javascript" ),
      checkFonts = require( "./checks/fonts" ),
      checkFaviconsAndIcons = require( "./checks/faviconsAndIcons" ),
      checkOpenGraph = require( "./checks/openGraph" ),
      checkCanonical = require( "./checks/canonical" ),
      checkEmbeds = require( "./checks/embeds" ),
      computePerformance = require( "./checks/performance" );

const ALL_CATEGORIES = [
  "http", "links", "external-links", "images", "video",
  "css", "javascript", "fonts", "icons", "opengraph", "canonical", "embeds",
];

function resolveCategories( { only, skip } ) {
  let categories = ALL_CATEGORIES;
  if ( only && only.length > 0 ) { categories = categories.filter( ( c ) => only.includes( c ) ); }
  if ( skip && skip.length > 0 ) { categories = categories.filter( ( c ) => !skip.includes( c ) ); }
  return new Set( categories );
}

async function run( browser, startUrl, opts = {} ) {
  const {
          depth, concurrency = 2, maxPages, timeout = 15, waitMs = 0,
          external = true, only = [], skip = [],
          onCrawlProgress = () => {}, onPhaseChange = () => {}, onCheckProgress = () => {},
        } = opts,
        startTime = Date.now(),
        categories = resolveCategories( { only, skip } ),
        timeoutMs = timeout * 1000;

  onPhaseChange( "crawl" );

  const { pages, origin } = await crawlSite( browser, startUrl, {
    depth, concurrency, maxPages, timeout, waitMs, onProgress: onCrawlProgress,
  } );

  onPhaseChange( "checks" );

  const pagePool = new PagePool( browser, concurrency, { onProgress: onCheckProgress } ),
        issues = [],
        asyncTasks = [];

  if ( categories.has( "http" ) ) { issues.push( ...checkHttp( pages ) ); }
  if ( categories.has( "links" ) ) { issues.push( ...checkLinks( pages, origin ) ); }
  if ( categories.has( "canonical" ) ) { issues.push( ...checkCanonical( pages, origin ) ); }

  if ( external && categories.has( "external-links" ) ) { asyncTasks.push( checkExternalLinks( pages, origin, pagePool, { timeoutMs } ) ); }
  if ( categories.has( "images" ) ) { asyncTasks.push( checkImages( pages, pagePool, { timeoutMs } ) ); }
  if ( categories.has( "video" ) ) { asyncTasks.push( checkVideo( pages, pagePool, { timeoutMs } ) ); }
  if ( categories.has( "css" ) ) { asyncTasks.push( checkCss( pages, pagePool, { timeoutMs } ) ); }
  if ( categories.has( "javascript" ) ) { asyncTasks.push( checkJavaScript( pages, pagePool, { timeoutMs } ) ); }
  if ( categories.has( "fonts" ) ) { asyncTasks.push( checkFonts( pages, pagePool, { timeoutMs } ) ); }
  if ( categories.has( "icons" ) ) { asyncTasks.push( checkFaviconsAndIcons( pages, pagePool, { timeoutMs } ) ); }
  if ( categories.has( "opengraph" ) ) { asyncTasks.push( checkOpenGraph( pages, pagePool, { timeoutMs } ) ); }
  if ( categories.has( "embeds" ) ) { asyncTasks.push( checkEmbeds( pages, pagePool, { timeoutMs } ) ); }

  const asyncResults = await Promise.all( asyncTasks );
  for ( const result of asyncResults ) { issues.push( ...result ); }

  const { metrics: performance, issues: performanceIssues } = computePerformance( pages, origin ),
        elapsedSeconds = ( ( Date.now() - startTime ) / 1000 ).toFixed( 1 );

  issues.push( ...performanceIssues );

  return {
    issues,
    performance,
    meta: { startUrl, pagesCrawled: pages.size, elapsedSeconds },
  };
}

module.exports = { run, ALL_CATEGORIES };
