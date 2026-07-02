"use strict";

const { test, before, after } = require( "node:test" ),
      assert = require( "node:assert/strict" ),
      path = require( "path" ),
      os = require( "os" ),
      fs = require( "fs" ),
      { execFile } = require( "child_process" ),
      { createFixtureServer, createDeadServer, listen } = require( "./fixtureServer" );

const FIXTURES_DIR = path.join( __dirname, "fixtures", "site" ),
      CLI_PATH = path.join( __dirname, "..", "index.js" );

let deadServer, mainServer, baseUrl;

before( async () => {
  deadServer = createDeadServer();
  const deadPort = await listen( deadServer );

  mainServer = createFixtureServer( FIXTURES_DIR, {
    "{{EXTERNAL_DEAD_URL}}": `http://127.0.0.1:${ deadPort }/nope`,
  } );
  const mainPort = await listen( mainServer );
  baseUrl = `http://127.0.0.1:${ mainPort }/`;
} );

after( async () => {
  await new Promise( ( resolve ) => mainServer.close( resolve ) );
  await new Promise( ( resolve ) => deadServer.close( resolve ) );
} );

function runCli( args ) {
  return new Promise( ( resolve ) => {
    execFile( process.execPath, [ CLI_PATH, ...args ], { timeout: 30000 }, ( error, stdout, stderr ) => {
      resolve( { code: error ? error.code : 0, stdout, stderr } );
    } );
  } );
}

test( "exits non-zero and writes JSON/HTML reports for a site with known issues", async () => {
  const jsonPath = path.join( os.tmpdir(), `ssv-report-${ Date.now() }.json` ),
        htmlPath = path.join( os.tmpdir(), `ssv-report-${ Date.now() }.html` );

  const { code, stdout } = await runCli( [ baseUrl, "--concurrency", "3", "--timeout", "10", "--json", jsonPath, "--html", htmlPath ] );

  assert.equal( code, 1, "should exit 1 because the fixture site has deliberate errors" );
  assert.match( stdout, /Summary: \d+ errors?/ );

  const jsonReport = JSON.parse( fs.readFileSync( jsonPath, "utf8" ) );
  assert.ok( jsonReport.issues.length > 0 );
  assert.ok( jsonReport.summary.errors > 0 );

  const htmlReport = fs.readFileSync( htmlPath, "utf8" );
  assert.match( htmlReport, /Static site validation report/ );

  fs.unlinkSync( jsonPath );
  fs.unlinkSync( htmlPath );
} );

test( "--help prints usage and exits 0", async () => {
  const { code, stdout } = await runCli( [ "--help" ] );
  assert.equal( code, 0 );
  assert.match( stdout, /available checks:/ );
} );
