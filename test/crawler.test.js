"use strict";

const { test, before, after } = require( "node:test" ),
      assert = require( "node:assert/strict" ),
      path = require( "path" ),
      puppeteer = require( "puppeteer" ),
      { createFixtureServer, createDeadServer, listen } = require( "./fixtureServer" ),
      { crawlSite } = require( "../src/crawler" ),
      { normalizeLink } = require( "../src/lib/urls" );

const FIXTURES_DIR = path.join( __dirname, "fixtures", "site" );

let deadServer, mainServer, browser, baseUrl, homeKey, crawlResult;

before( async () => {
  deadServer = createDeadServer();
  const deadPort = await listen( deadServer );

  mainServer = createFixtureServer( FIXTURES_DIR, {
    "{{EXTERNAL_DEAD_URL}}": `http://127.0.0.1:${ deadPort }/nope`,
  } );
  const mainPort = await listen( mainServer );
  baseUrl = `http://127.0.0.1:${ mainPort }/`;
  homeKey = normalizeLink( baseUrl );

  browser = await puppeteer.launch( { headless: true, args: [ "--no-sandbox" ] } );
  crawlResult = await crawlSite( browser, baseUrl, { concurrency: 2, timeout: 10 } );
} );

after( async () => {
  await browser.close();
  await new Promise( ( resolve ) => mainServer.close( resolve ) );
  await new Promise( ( resolve ) => deadServer.close( resolve ) );
} );

test( "discovers all internal pages reachable from the start URL", () => {
  const urls = Array.from( crawlResult.pages.keys() );
  assert.ok( urls.includes( homeKey ) );
  assert.ok( urls.includes( `${ homeKey }/docs` ) );
  assert.ok( urls.includes( `${ homeKey }/blog` ) );
} );

test( "captures links, images, stylesheets and scripts on the home page", () => {
  const home = crawlResult.pages.get( homeKey );

  assert.ok( home, "home page record should exist" );
  assert.equal( home.status, 200 );
  assert.ok( home.links.some( ( l ) => l.raw === "/pricing-old" ) );
  assert.ok( home.images.some( ( i ) => i.raw === "" ) );
  assert.ok( home.images.some( ( i ) => i.raw === "undefined" ) );
  assert.equal( home.stylesheets.length, 1 );
  assert.equal( home.scripts.length, 1 );
} );

test( "captures duplicate canonical tags and anchor ids on the docs page", () => {
  const docs = crawlResult.pages.get( `${ homeKey }/docs` );
  assert.ok( docs, "docs page record should exist" );
  assert.equal( docs.canonicalLinks.length, 2 );
  assert.ok( docs.anchorIds.includes( "installation" ) );
} );
