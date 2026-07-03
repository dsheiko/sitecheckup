"use strict";

const { tierFor } = require( "./tier" );

const EXAMPLES_LIMIT = 3;

const URL_IN_TEXT_RE = /https?:\/\/[^\s)]+/g;

// A segment like "my-blog-post" or "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4" is what varies
// between otherwise-identical URLs (a slug, a hash, a numeric id). Templating it out is
// what lets 285 broken share links that only differ by slug collapse into one pattern.
function templateSegment( segment ) {
  if ( !segment ) { return segment; }
  if ( /^\d+$/.test( segment ) ) { return "{id}"; }
  if ( /^[0-9a-f]{8,}$/i.test( segment ) ) { return "{hash}"; }
  if ( segment.length > 6 && /^[a-z0-9]+(-[a-z0-9]+)+$/i.test( segment ) ) { return "{slug}"; }
  return segment;
}

function templateFreeform( text ) {
  const [ pathPart, queryPart ] = text.split( "?" ),
        pathTemplated = pathPart.split( "/" ).map( templateSegment ).join( "/" );

  if ( !queryPart ) { return pathTemplated; }

  const keys = Array.from( new Set( queryPart.split( "&" ).map( ( pair ) => pair.split( "=" )[ 0 ] ).filter( Boolean ) ) );
  return keys.length ? `${ pathTemplated }?${ keys.map( ( k ) => `${ k }={value}` ).join( "&" ) }` : pathTemplated;
}

function templateUrl( rawUrl ) {
  if ( !rawUrl ) { return rawUrl; }

  let parsed;
  try { parsed = new URL( rawUrl ); } catch ( e ) { return templateFreeform( rawUrl ); }

  const pathname = parsed.pathname.split( "/" ).map( templateSegment ).join( "/" );
  let result = `${ parsed.protocol }//${ parsed.host }${ pathname }`;

  const paramKeys = Array.from( new Set( parsed.searchParams.keys() ) );
  if ( paramKeys.length > 0 ) { result += `?${ paramKeys.map( ( k ) => `${ k }={value}` ).join( "&" ) }`; }
  if ( parsed.hash ) { result += `#${ templateSegment( parsed.hash.slice( 1 ) ) }`; }

  return result;
}

function templateMessage( message ) {
  return message.replace( URL_IN_TEXT_RE, ( match ) => templateUrl( match ) );
}

// Template-driven sites don't just repeat the same bug across pages (that's what
// groupIssues collapses) — the same bug can also show up at hundreds of distinct URLs
// that only differ by a slug or query value (e.g. every "//share?ref=..." link). Those
// still pass groupIssues as separate rows because the dedup key includes the exact
// target. This clusters already-deduped issue groups by a templated target/message so
// that kind of duplication surfaces as one row with an occurrence count.
function groupByPattern( groups ) {
  const patterns = new Map();

  for ( const group of groups ) {
    const targetTemplate = templateUrl( group.target ),
          messageTemplate = templateMessage( group.message ),
          key = `${ group.category }|${ group.severity }|${ messageTemplate }|${ targetTemplate }`;

    let pattern = patterns.get( key );

    if ( !pattern ) {
      pattern = {
        category: group.category,
        severity: group.severity,
        confidence: group.confidence,
        tier: group.tier,
        // targetTemplate keeps the host verbatim (only the path/query is templated), so
        // every group folded into this pattern shares the same host and therefore the
        // same scope — no "mixed" case needed here, unlike confidence.
        scope: group.scope,
        messageTemplate,
        targetTemplate,
        occurrenceCount: 0,
        totalPageCount: 0,
        examples: [],
      };
      patterns.set( key, pattern );
    } else if ( pattern.confidence !== group.confidence ) {
      pattern.confidence = "mixed";
    }

    pattern.occurrenceCount++;
    pattern.totalPageCount += group.pageCount;
    if ( pattern.examples.length < EXAMPLES_LIMIT ) {
      pattern.examples.push( { target: group.target, message: group.message, pageCount: group.pageCount, pages: group.pages } );
    }
  }

  // Computed last, since a pattern's confidence can still turn to "mixed" on any
  // iteration above — tier must reflect the final confidence, not a partial one.
  for ( const pattern of patterns.values() ) {
    pattern.tier = tierFor( pattern.severity, pattern.confidence );
  }

  // A pattern that only ever matched one distinct issue isn't collapsing anything —
  // it's just that issue's own group, already covered by groupIssues.
  return Array.from( patterns.values() ).filter( ( p ) => p.occurrenceCount > 1 );
}

module.exports = { groupByPattern, templateUrl, templateMessage };
