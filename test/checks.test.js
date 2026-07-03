"use strict";

const { test, before, after } = require( "node:test" ),
      assert = require( "node:assert/strict" ),
      path = require( "path" ),
      puppeteer = require( "puppeteer" ),
      { createFixtureServer, createDeadServer, listen } = require( "./fixtureServer" ),
      { crawlSite } = require( "../src/crawler" ),
      PagePool = require( "../src/lib/pagePool" ),
      { normalizeLink } = require( "../src/lib/urls" ),
      checkHttp = require( "../src/checks/http" ),
      checkLinks = require( "../src/checks/links" ),
      checkExternalLinks = require( "../src/checks/externalLinks" ),
      checkImages = require( "../src/checks/images" ),
      checkCss = require( "../src/checks/css" ),
      checkCanonical = require( "../src/checks/canonical" ),
      computePerformance = require( "../src/checks/performance" );

const FIXTURES_DIR = path.join( __dirname, "fixtures", "site" );

let deadServer, mainServer, browser, pagePool, baseUrl, homeKey, docsKey, pages, origin;

before( async () => {
  deadServer = createDeadServer();
  const deadPort = await listen( deadServer );

  mainServer = createFixtureServer( FIXTURES_DIR, {
    "{{EXTERNAL_DEAD_URL}}": `http://127.0.0.1:${ deadPort }/nope`,
  } );
  const mainPort = await listen( mainServer );
  baseUrl = `http://127.0.0.1:${ mainPort }/`;
  homeKey = normalizeLink( baseUrl );
  docsKey = `${ homeKey }/docs`;

  browser = await puppeteer.launch( { headless: true, args: [ "--no-sandbox" ] } );
  pagePool = new PagePool( browser, 3 );

  const crawlResult = await crawlSite( browser, baseUrl, { concurrency: 2, timeout: 10 } );
  pages = crawlResult.pages;
  origin = crawlResult.origin;
} );

after( async () => {
  await browser.close();
  await new Promise( ( resolve ) => mainServer.close( resolve ) );
  await new Promise( ( resolve ) => deadServer.close( resolve ) );
} );

test( "checkHttp flags the 404 page", () => {
  const issues = checkHttp( pages ),
        pricingIssue = issues.find( ( i ) => i.page === `${ homeKey }/pricing-old` );
  assert.ok( pricingIssue, "expected an issue for /pricing-old" );
  assert.equal( pricingIssue.severity, "error" );
} );

test( "checkLinks flags the broken internal link and the broken anchor", () => {
  const issues = checkLinks( pages, origin ),
        brokenLink = issues.find( ( i ) => i.target === `${ homeKey }/pricing-old` ),
        brokenAnchor = issues.find( ( i ) => i.target === `${ docsKey }#foobar` ),
        validAnchor = issues.find( ( i ) => i.target === `${ docsKey }#installation` );

  assert.ok( brokenLink, "expected a broken internal link issue" );
  assert.ok( brokenAnchor, "expected a missing anchor issue for #foobar" );
  assert.equal( validAnchor, undefined, "the #installation anchor exists and should not be flagged" );
} );

test( "checkExternalLinks classifies the dead external link", async () => {
  const issues = await checkExternalLinks( pages, origin, pagePool, { timeoutMs: 5000 } ),
        deadIssue = issues.find( ( i ) => i.page === homeKey );
  assert.ok( deadIssue, "expected the external dead link to be flagged" );
  assert.equal( deadIssue.meta.classification, "Dead" );
} );

test( "checkImages flags empty src, literal 'undefined' src and a missing file", async () => {
  const issues = await checkImages( pages, pagePool, { timeoutMs: 5000 } );

  assert.ok( issues.some( ( i ) => /empty image src/.test( i.message ) ) );
  assert.ok( issues.some( ( i ) => /undefined/.test( i.message ) ) );
  assert.ok( issues.some( ( i ) => i.target.endsWith( "/assets/missing.webp" ) ) );
  assert.ok( !issues.some( ( i ) => i.target.endsWith( "/assets/logo.png" ) ), "the real logo image should not be flagged" );
} );

test( "checkCss flags the missing background-image and the missing @font-face asset", async () => {
  const issues = await checkCss( pages, pagePool, { timeoutMs: 5000 } );

  assert.ok( issues.some( ( i ) => i.target.endsWith( "/assets/missing-bg.png" ) ) );
  assert.ok( issues.some( ( i ) => i.target.endsWith( "/assets/fonts/missing-font.woff2" ) ) );
} );

test( "checkCanonical flags the duplicate canonical tags on the docs page", () => {
  const issues = checkCanonical( pages, origin ),
        duplicateIssue = issues.find( ( i ) => i.page === docsKey && /Duplicate canonical/.test( i.message ) );
  assert.ok( duplicateIssue );
  assert.equal( duplicateIssue.severity, "warning" );
} );

test( "computePerformance exposes a per-page breakdown and a deduplicated request count", () => {
  const { metrics } = computePerformance( pages, origin );

  assert.ok( Array.isArray( metrics.pages ) && metrics.pages.length > 0, "expected a non-empty per-page breakdown" );
  assert.equal( metrics.pages.length, pages.size, "expected one entry per crawled page" );
  assert.ok( metrics.pages.every( ( p ) => typeof p.bytes === "number" && typeof p.requestCount === "number" ) );

  for ( let i = 1; i < metrics.pages.length; i++ ) {
    assert.ok( metrics.pages[ i - 1 ].bytes >= metrics.pages[ i ].bytes, "expected pages sorted heaviest-first" );
  }

  assert.equal( typeof metrics.uniqueRequestCount, "number" );
  assert.ok( metrics.uniqueRequestCount <= metrics.requestCount, "deduplicated count should never exceed the raw count" );
} );
