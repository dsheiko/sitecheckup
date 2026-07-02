"use strict";

const test = require( "node:test" ),
      assert = require( "node:assert/strict" ),
      { normalizeLink, getFragment, truncateUrl, resolveUrl, toOrigin, isSameOrigin } = require( "../src/lib/urls" );

test( "normalizeLink strips hash, query and trailing slash", () => {
  assert.equal( normalizeLink( "https://example.com/docs/?x=1" ), "https://example.com/docs" );
  assert.equal( normalizeLink( "https://example.com/docs#section" ), "https://example.com/docs" );
  assert.equal( normalizeLink( "https://example.com//docs//" ), "https://example.com/docs" );
} );

test( "getFragment extracts the hash fragment", () => {
  assert.equal( getFragment( "https://example.com/docs#installation" ), "installation" );
  assert.equal( getFragment( "https://example.com/docs" ), null );
} );

test( "truncateUrl shortens long urls with an ellipsis", () => {
  const long = "https://example.com/" + "a".repeat( 100 );
  const truncated = truncateUrl( long, 20 );
  assert.ok( truncated.length <= 20 );
  assert.match( truncated, /\.\.\./ );
} );

test( "resolveUrl resolves relative urls against a base, returns null when invalid", () => {
  assert.equal( resolveUrl( "/docs", "https://example.com/blog/post" ), "https://example.com/docs" );
  assert.equal( resolveUrl( "not a url", "not a base either" ), null );
} );

test( "isSameOrigin compares protocol, hostname and port", () => {
  const origin = toOrigin( "https://example.com:8080/a" );
  assert.equal( isSameOrigin( "https://example.com:8080/b", origin ), true );
  assert.equal( isSameOrigin( "https://example.com/b", origin ), false );
  assert.equal( isSameOrigin( "http://example.com:8080/b", origin ), false );
} );
