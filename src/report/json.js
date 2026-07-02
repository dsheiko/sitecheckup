"use strict";

const fs = require( "fs" ),
      groupIssues = require( "../lib/groupIssues" ),
      { groupByPattern } = require( "../lib/groupPatterns" );

function writeJsonReport( filePath, { issues, performance, meta } ) {
  const groups = groupIssues( issues ),
        patterns = groupByPattern( groups ).sort( ( a, b ) => b.totalPageCount - a.totalPageCount );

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
    },
    issues: groups,
    patterns,
  };

  fs.writeFileSync( filePath, JSON.stringify( report, null, 2 ) + "\n" );
}

module.exports = writeJsonReport;
