"use strict";

const http = require( "http" ),
      fs = require( "fs" ),
      path = require( "path" );

const MIME = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".mp4": "video/mp4",
};

function resolveFilePath( rootDir, urlPath ) {
  const normalizedRoot = path.normalize( rootDir );
  let filePath = path.normalize( path.join( rootDir, urlPath ) );

  if ( !filePath.startsWith( normalizedRoot ) ) { return null; }

  if ( fs.existsSync( filePath ) && fs.statSync( filePath ).isDirectory() ) {
    filePath = path.join( filePath, "index.html" );
  } else if ( !fs.existsSync( filePath ) && path.extname( filePath ) === "" ) {
    // static hosts commonly serve /docs -> /docs/index.html even without a trailing slash
    const asDirectory = path.join( filePath, "index.html" );
    if ( fs.existsSync( asDirectory ) ) { filePath = asDirectory; }
  }

  return filePath;
}

function createFixtureServer( rootDir, replacements = {} ) {
  return http.createServer( ( req, res ) => {
    const urlPath = decodeURIComponent( req.url.split( "?" )[ 0 ] ),
          filePath = resolveFilePath( rootDir, urlPath );

    if ( !filePath ) {
      res.writeHead( 403 );
      res.end();
      return;
    }

    fs.readFile( filePath, ( err, data ) => {
      if ( err ) {
        res.writeHead( 404, { "Content-Type": "text/plain" } );
        res.end( "Not found" );
        return;
      }

      const ext = path.extname( filePath ),
            contentType = MIME[ ext ] || "application/octet-stream";

      let body = data;
      if ( contentType === "text/html" ) {
        let text = data.toString( "utf8" );
        for ( const [ key, value ] of Object.entries( replacements ) ) {
          text = text.split( key ).join( value );
        }
        body = Buffer.from( text, "utf8" );
      }

      res.writeHead( 200, { "Content-Type": contentType, "Content-Length": body.length } );
      res.end( body );
    } );
  } );
}

function createDeadServer() {
  return http.createServer( ( req, res ) => {
    res.writeHead( 404, { "Content-Type": "text/plain" } );
    res.end( "gone" );
  } );
}

function listen( server ) {
  return new Promise( ( resolve ) => {
    server.listen( 0, "127.0.0.1", () => resolve( server.address().port ) );
  } );
}

module.exports = { createFixtureServer, createDeadServer, listen };
