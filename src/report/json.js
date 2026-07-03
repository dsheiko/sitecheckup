"use strict";

const fs = require( "fs" ),
      groupIssues = require( "../lib/groupIssues" ),
      { groupByPattern } = require( "../lib/groupPatterns" );

// Ties tier to a sort rank so "action" issues surface first regardless of how many
// pages they hit — a single dead link matters more than 90 pages of a cosmetic redirect.
const TIER_RANK = { action: 0, review: 1, noise: 2 },

      // Within the same tier, a broken link back at crytek.com itself outranks a dead
      // third-party page — it's the same severity, but one is our own bug and the other
      // is someone else's page rotting. Issues without a meaningful scope (most
      // categories aren't about links at all) sort as if "external", i.e. unaffected.
      SCOPE_RANK = { site: 0, external: 1 },

      byPriority = ( pageCountKey ) => ( a, b ) =>
        TIER_RANK[ a.tier ] - TIER_RANK[ b.tier ] ||
        ( SCOPE_RANK[ a.scope ] ?? 1 ) - ( SCOPE_RANK[ b.scope ] ?? 1 ) ||
        b[ pageCountKey ] - a[ pageCountKey ];

function writeJsonReport( filePath, { issues, performance, meta } ) {
  const groups = groupIssues( issues ).sort( byPriority( "pageCount" ) ),
        patterns = groupByPattern( groups ).sort( byPriority( "totalPageCount" ) );

  const report = {
    meta,
    performance,
    summary: {
      // Raw, pre-dedup instance counts (one per affected page). Kept for backward
      // compatibility, but distinctErrors/distinctWarnings/distinctInfo below are what
      // matches issues.length by severity — errors/warnings/info do not.
      errors: issues.filter( ( i ) => i.severity === "error" ).length,
      warnings: issues.filter( ( i ) => i.severity === "warning" ).length,
      info: issues.filter( ( i ) => i.severity === "info" ).length,
      distinctIssues: groups.length,
      distinctErrors: groups.filter( ( g ) => g.severity === "error" ).length,
      distinctWarnings: groups.filter( ( g ) => g.severity === "warning" ).length,
      distinctInfo: groups.filter( ( g ) => g.severity === "info" ).length,
      // Issues whose confidence is "low" come from statuses (401/403/429/999) commonly
      // returned by bot/WAF protection rather than a genuinely missing resource — they
      // need a human to verify before being treated as confirmed defects.
      highConfidenceIssues: groups.filter( ( g ) => g.confidence === "high" ).length,
      lowConfidenceIssues: groups.filter( ( g ) => g.confidence === "low" ).length,
      patternCount: patterns.length,
      // See lib/tier.js. actionIssues is the number worth triaging; noiseIssues is safe
      // to ignore by default (e.g. a rebrand redirect that still works); reviewIssues
      // sits in between because the signal itself is unconfirmed (bot-blocked statuses).
      actionIssues: groups.filter( ( g ) => g.tier === "action" ).length,
      reviewIssues: groups.filter( ( g ) => g.tier === "review" ).length,
      noiseIssues: groups.filter( ( g ) => g.tier === "noise" ).length,
      // "links" is always scope:"site" by construction (it only checks same-origin
      // targets), so this counts external-links entries that turned out to point back
      // at crytek.com anyway (a bare, www, or subdomain variant) — the case that used to
      // hide indistinguishably among third-party dead links.
      siteIssues: groups.filter( ( g ) => g.scope === "site" ).length,
      selfReferentialExternalLinks: groups.filter( ( g ) => g.category === "external-links" && g.scope === "site" ).length,
    },
    issues: groups,
    patterns,
  };

  fs.writeFileSync( filePath, JSON.stringify( report, null, 2 ) + "\n" );
}

module.exports = writeJsonReport;
