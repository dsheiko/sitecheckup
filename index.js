#!/usr/bin/env node

const puppeteer = require( "puppeteer" ),
      cliProgress = require( "cli-progress" ),
      { name, version } = require( "./package.json" ),
      argv = require( "minimist" )( process.argv.slice( 2 ) ),
      { normalizeLink, truncateUrl } = require( "./src/lib/urls" ),
      { run, ALL_CATEGORIES } = require( "./src/runner" ),
      { printReport } = require( "./src/report/console" ),
      writeJsonReport = require( "./src/report/json" ),
      writeHtmlReport = require( "./src/report/html" ),
      isTTY = !!process.stdout.isTTY,
      showUsage = () => console.log( `${ name }@${ version } <url> [options]

where:

<url>              base URL of the deployed site (e.g. https://dsheiko.com)
--depth N          limit crawl depth (default: unlimited)
--concurrency N    parallel pages (default: 2)
--max N            stop after N pages
--timeout N        page timeout in seconds (default: 15)
--wait N           extra ms to wait after page load for JS rendering (default: 0)
--only cats        comma-separated list of checks to run (default: all)
--skip cats        comma-separated list of checks to skip
--no-external      skip external link checking
--json file        write a JSON report to file
--html file        write an HTML report to file
--fail-on level    exit non-zero on "error" (default) or "warning"
--debug            verbose stderr logging
--help, -h         show this help

available checks: ${ ALL_CATEGORIES.join( ", " ) }
` );

if ( argv.help || argv.h ) {
  showUsage();
  process.exit( 0 );
}

async function main( startUrl, opts ) {
  const { failOn, jsonFile, htmlFile, debug } = opts,
        dbg = debug ? ( msg ) => process.stderr.write( msg + "\n" ) : () => {};

  const bar = isTTY
    ? new cliProgress.SingleBar( {
        format: " {bar} {percentage}% | {value}/{total} | {url}"
      }, cliProgress.Presets.shades_classic )
    : null;

  if ( isTTY ) { console.log( `validating ${ startUrl }` ); }

  const browser = await puppeteer.launch( {
    headless: true,
    ignoreHTTPSErrors: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-features=EncryptedClientHello,TLS13EarlyData",
      "--ssl-version-max=tls1.2",
      "--ignore-certificate-errors",
    ],
  } );

  const cleanup = async () => {
    try { await browser.close(); } catch ( e ) { /* ignore */ }
  };

  process.on( "SIGINT", async () => {
    if ( bar ) { bar.stop(); }
    await cleanup();
    process.exit( 130 );
  } );

  if ( bar ) { bar.start( 1, 0, { url: truncateUrl( startUrl ) } ); }

  try {
    const result = await run( browser, startUrl, {
      ...opts,
      onCrawlProgress: ( { processed, total, url } ) => {
        dbg( `[crawl] ${ url }` );
        if ( bar ) {
          bar.setTotal( total );
          bar.update( processed, { url: truncateUrl( url ) } );
        }
      },
      onPhaseChange: ( phase ) => {
        if ( phase === "checks" && bar ) {
          bar.stop();
          if ( isTTY ) { console.log( "\nrunning validation checks...\n" ); }
          bar.start( 1, 0, { url: "" } );
        }
      },
      onCheckProgress: ( { completed, total, label } ) => {
        if ( bar ) {
          bar.setTotal( total );
          bar.update( completed, { url: label ? truncateUrl( label ) : "" } );
        }
      },
    } );

    if ( bar ) { bar.stop(); }

    printReport( result, { jsonFile, htmlFile } );

    if ( jsonFile ) {
      writeJsonReport( jsonFile, result );
      console.log( `\nJSON report written to ${ jsonFile }` );
    }

    if ( htmlFile ) {
      writeHtmlReport( htmlFile, result );
      console.log( `HTML report written to ${ htmlFile }` );
    }

    await cleanup();

    const errorCount = result.issues.filter( ( i ) => i.severity === "error" ).length,
          warningCount = result.issues.filter( ( i ) => i.severity === "warning" ).length,
          shouldFail = failOn === "warning" ? ( errorCount + warningCount ) > 0 : errorCount > 0;

    process.exit( shouldFail ? 1 : 0 );
  } catch ( e ) {
    if ( bar ) { bar.stop(); }
    console.error( `Error: ${ e.message }` );
    await cleanup();
    process.exit( 1 );
  }
}

if ( isTTY ) {
  console.log( `${ name }@${ version } – A post-deploy site integrity checker\n` );
}

if ( argv._.length === 1 ) {
  const [ startUrl ] = argv._,
        normalized = normalizeLink( startUrl );

  if ( !/^https?:\/\//i.test( normalized ) ) {
    console.error( `Error: URL must use http:// or https://` );
    process.exit( 1 );
  }

  const failOn = argv[ "fail-on" ] || "error";
  if ( failOn !== "error" && failOn !== "warning" ) {
    console.error( `Error: --fail-on must be "error" or "warning"` );
    process.exit( 1 );
  }

  main( normalized, {
    depth:        argv.depth != null ? parseInt( argv.depth, 10 ) : undefined,
    concurrency:  argv.concurrency != null ? parseInt( argv.concurrency, 10 ) : 2,
    maxPages:     argv.max != null ? parseInt( argv.max, 10 ) : undefined,
    timeout:      argv.timeout != null ? parseInt( argv.timeout, 10 ) : 15,
    waitMs:       argv.wait != null ? parseInt( argv.wait, 10 ) : 0,
    external:     argv.external !== false,
    only:         argv.only ? String( argv.only ).split( "," ).map( ( s ) => s.trim() ) : [],
    skip:         argv.skip ? String( argv.skip ).split( "," ).map( ( s ) => s.trim() ) : [],
    jsonFile:     argv.json || null,
    htmlFile:     argv.html || null,
    failOn,
    debug:        !!argv.debug,
  } );
} else {
  showUsage();
}
