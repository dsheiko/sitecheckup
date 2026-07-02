"use strict";

const test = require( "node:test" ),
      assert = require( "node:assert/strict" ),
      { expectedContentTypes, contentTypeMatches, classifyNavigationError } = require( "../src/lib/classify" );

test( "expectedContentTypes maps known extensions", () => {
  assert.deepEqual( expectedContentTypes( "https://example.com/a.css" ), [ "text/css" ] );
  assert.equal( expectedContentTypes( "https://example.com/a.unknownext" ), null );
} );

test( "contentTypeMatches ignores charset suffixes and unknown expectations", () => {
  assert.equal( contentTypeMatches( "text/css; charset=utf-8", [ "text/css" ] ), true );
  assert.equal( contentTypeMatches( "text/plain", [ "text/css" ] ), false );
  assert.equal( contentTypeMatches( "text/plain", null ), true );
} );

test( "classifyNavigationError buckets common Chrome error strings", () => {
  assert.equal( classifyNavigationError( "Navigation timeout of 15000 ms exceeded" ), "timeout" );
  assert.equal( classifyNavigationError( "net::ERR_CERT_AUTHORITY_INVALID" ), "ssl" );
  assert.equal( classifyNavigationError( "net::ERR_NAME_NOT_RESOLVED" ), "dns" );
  assert.equal( classifyNavigationError( "net::ERR_TOO_MANY_REDIRECTS" ), "circular" );
  assert.equal( classifyNavigationError( "net::ERR_CONNECTION_REFUSED" ), "dead" );
} );
