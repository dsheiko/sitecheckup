"use strict";

const { normalizeLink, toOrigin, isSameOrigin, isHttpUrl } = require( "./lib/urls" ),
      { isHtmlUrl } = require( "./lib/classify" );

function extractPageData( page ) {
  return page.evaluate( () => {
    const abs = ( url ) => {
      if ( !url ) { return null; }
      try { return new URL( url, document.baseURI ).href; } catch ( e ) { return null; }
    };

    const snippet = ( value, max ) => ( value ? value.replace( /\s+/g, " " ).trim().slice( 0, max ) : "" );

    const links = Array.from( document.querySelectorAll( "a[href]" ) ).map( ( a ) => ( {
            raw: a.getAttribute( "href" ),
            resolved: abs( a.getAttribute( "href" ) ),
            text: snippet( a.textContent, 120 ),
            html: snippet( a.outerHTML, 300 ),
          } ) ),

          images = Array.from( document.querySelectorAll( "img" ) ).map( ( img ) => ( {
            raw: img.getAttribute( "src" ),
            resolved: abs( img.getAttribute( "src" ) ),
            alt: img.getAttribute( "alt" ),
          } ) ),

          stylesheets = Array.from( document.querySelectorAll( "link[rel~=stylesheet]" ) )
            .map( ( l ) => abs( l.getAttribute( "href" ) ) )
            .filter( Boolean ),

          scripts = Array.from( document.querySelectorAll( "script[src]" ) )
            .map( ( s ) => abs( s.getAttribute( "src" ) ) )
            .filter( Boolean ),

          iframes = Array.from( document.querySelectorAll( "iframe[src]" ) )
            .map( ( f ) => abs( f.getAttribute( "src" ) ) )
            .filter( Boolean ),

          selfHostedVideos = Array.from( document.querySelectorAll( "video source[src], video[src]" ) )
            .map( ( v ) => abs( v.getAttribute( "src" ) ) )
            .filter( Boolean ),

          preloadFonts = Array.from( document.querySelectorAll( "link[rel=preload][as=font]" ) )
            .map( ( l ) => abs( l.getAttribute( "href" ) ) )
            .filter( Boolean ),

          canonicalLinks = Array.from( document.querySelectorAll( "link[rel=canonical]" ) )
            .map( ( l ) => abs( l.getAttribute( "href" ) ) ),

          ogImageEl = document.querySelector( "meta[property='og:image']" ),
          twitterImageEl = document.querySelector( "meta[name='twitter:image']" ),
          faviconEl = document.querySelector( "link[rel~=icon]" ),
          appleTouchIconEl = document.querySelector( "link[rel='apple-touch-icon']" ),
          manifestEl = document.querySelector( "link[rel='manifest']" ),
          maskIconEl = document.querySelector( "link[rel='mask-icon']" ),

          idAttrs = Array.from( document.querySelectorAll( "[id]" ) ).map( ( el ) => el.id ),
          nameAttrs = Array.from( document.querySelectorAll( "a[name]" ) ).map( ( el ) => el.getAttribute( "name" ) );

    return {
      links,
      images,
      stylesheets,
      scripts,
      iframes,
      selfHostedVideos,
      preloadFonts,
      canonicalLinks,
      ogImage: ogImageEl ? abs( ogImageEl.getAttribute( "content" ) ) : null,
      twitterImage: twitterImageEl ? abs( twitterImageEl.getAttribute( "content" ) ) : null,
      favicon: faviconEl ? abs( faviconEl.getAttribute( "href" ) ) : null,
      appleTouchIcon: appleTouchIconEl ? abs( appleTouchIconEl.getAttribute( "href" ) ) : null,
      manifest: manifestEl ? abs( manifestEl.getAttribute( "href" ) ) : null,
      maskIcon: maskIconEl ? abs( maskIconEl.getAttribute( "href" ) ) : null,
      anchorIds: idAttrs.concat( nameAttrs ),
      title: document.title,
    };
  } );
}

async function crawlPage( browser, url, { timeout, waitMs } ) {
  const page = await browser.newPage(),
        networkResponses = [],
        networkFailures = [],
        consoleErrors = [],
        pageErrors = [];

  page.on( "console", ( msg ) => {
    if ( msg.type() === "error" ) { consoleErrors.push( msg.text() ); }
  } );
  page.on( "pageerror", ( err ) => { pageErrors.push( err.message ); } );
  page.on( "requestfailed", ( req ) => {
    const failure = req.failure();
    networkFailures.push( { url: req.url(), errorText: failure ? failure.errorText : "unknown", resourceType: req.resourceType() } );
  } );
  page.on( "response", ( response ) => {
    networkResponses.push( {
      url: response.url(),
      status: response.status(),
      resourceType: response.request().resourceType(),
      headers: response.headers(),
      fromCache: response.fromCache(),
    } );
  } );

  try {
    await page.setExtraHTTPHeaders( { "Accept-Language": "en-US,en;q=0.9" } );
    const response = await page.goto( url, { waitUntil: "networkidle2", timeout: timeout * 1000 } );

    // Scroll to the bottom so widgets that mount on scroll/viewport-intersection
    // (lazy-loaded iframes, comment widgets, etc.) get a chance to appear before
    // the DOM is snapshotted — otherwise their content looks "missing".
    await page.evaluate( () => window.scrollTo( 0, document.body.scrollHeight ) ).catch( () => {} );
    await new Promise( ( r ) => setTimeout( r, 300 ) );

    if ( waitMs > 0 ) { await new Promise( ( r ) => setTimeout( r, waitMs ) ); }

    const domData = await extractPageData( page ),
          redirectChain = response ? response.request().redirectChain().map( ( r ) => r.url() ) : [],
          securityDetails = response ? response.securityDetails() : null;

    return {
      url,
      finalUrl: response ? response.url() : url,
      status: response ? response.status() : null,
      redirectChain,
      redirected: redirectChain.length > 0,
      securityDetails: securityDetails ? {
        protocol: securityDetails.protocol(),
        validFrom: securityDetails.validFrom(),
        validTo: securityDetails.validTo(),
        issuer: securityDetails.issuer(),
        subjectName: securityDetails.subjectName(),
      } : null,
      headers: response ? response.headers() : {},
      ...domData,
      networkResponses,
      networkFailures,
      consoleErrors,
      pageErrors,
      error: null,
    };
  } catch ( e ) {
    return { url, error: e.message, status: null, redirectChain: [], redirected: false };
  } finally {
    await page.close().catch( () => {} );
  }
}

async function crawlSite( browser, startUrl, opts = {} ) {
  const { depth, concurrency = 2, maxPages, timeout = 15, waitMs = 0, onProgress = () => {} } = opts,
        origin = toOrigin( startUrl ),
        discovered = new Set( [ normalizeLink( startUrl ) ] ),
        queue = [ { url: normalizeLink( startUrl ), depth: 0 } ],
        pages = new Map(),
        crawlErrors = [];

  let processed = 0;

  while ( queue.length > 0 ) {
    const batch = queue.splice( 0, concurrency );

    await Promise.all( batch.map( async ( { url, depth: currentDepth } ) => {
      if ( maxPages != null && processed >= maxPages ) { return; }

      const record = await crawlPage( browser, url, { timeout, waitMs } );

      if ( record.error ) {
        crawlErrors.push( { url, error: record.error } );
      } else if ( depth === undefined || currentDepth < depth ) {
        for ( const link of record.links ) {
          const resolved = link.resolved;
          if ( !resolved || !isHttpUrl( resolved ) || !isSameOrigin( resolved, origin ) || !isHtmlUrl( resolved ) ) { continue; }
          const normalized = normalizeLink( resolved );
          if ( !discovered.has( normalized ) ) {
            discovered.add( normalized );
            queue.push( { url: normalized, depth: currentDepth + 1 } );
          }
        }
      }

      pages.set( url, record );
      processed++;
      onProgress( { processed, total: discovered.size, url } );
    } ) );
  }

  return { pages, crawlErrors, origin };
}

module.exports = { crawlSite, crawlPage, extractPageData };
