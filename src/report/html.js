"use strict";

const fs = require( "fs" ),
      groupIssues = require( "../lib/groupIssues" ),
      { groupByPattern } = require( "../lib/groupPatterns" );

const CATEGORY_LABELS = {
  http: "HTTP integrity",
  links: "Internal links",
  "external-links": "External links",
  images: "Images",
  video: "Video",
  css: "CSS",
  javascript: "JavaScript",
  fonts: "Fonts",
  icons: "Favicons & icons",
  opengraph: "Open Graph assets",
  canonical: "Canonical URLs",
  embeds: "Embedded resources",
};

function escapeHtml( value ) {
  return String( value )
    .replace( /&/g, "&amp;" )
    .replace( /</g, "&lt;" )
    .replace( />/g, "&gt;" )
    .replace( /"/g, "&quot;" );
}

function formatBytes( bytes ) {
  if ( !bytes ) { return "0 B"; }
  const units = [ "B", "KB", "MB", "GB" ];
  let value = bytes,
      unitIndex = 0;

  while ( value >= 1024 && unitIndex < units.length - 1 ) {
    value /= 1024;
    unitIndex++;
  }

  return `${ value.toFixed( unitIndex === 0 ? 0 : 1 ) } ${ units[ unitIndex ] }`;
}

function renderConfidenceBadge( confidence ) {
  return `<span class="badge badge-confidence-${ escapeHtml( confidence ) }">${ escapeHtml( confidence ) }</span>`;
}

function renderContext( group ) {
  const sample = group.contexts && group.contexts[ 0 ];
  if ( !sample || !sample.text ) { return ""; }
  return `<div class="context" title="${ escapeHtml( sample.html || "" ) }">${ escapeHtml( sample.text ) }</div>`;
}

function renderIssueRows( groups ) {
  return groups.map( ( group ) => `
    <tr class="row-${ escapeHtml( group.severity ) }">
      <td class="badge badge-${ escapeHtml( group.severity ) }">${ escapeHtml( group.severity ) }</td>
      <td>${ renderConfidenceBadge( group.confidence ) }</td>
      <td>${ escapeHtml( CATEGORY_LABELS[ group.category ] || group.category ) }</td>
      <td>${ group.pageCount }</td>
      <td class="url">${ escapeHtml( group.pages[ 0 ] ) }${ group.pageCount > group.pages.length ? ` +${ group.pageCount - group.pages.length } more` : "" }</td>
      <td>${ escapeHtml( group.message ) }${ renderContext( group ) }</td>
    </tr>` ).join( "" );
}

function renderPatternRows( patterns ) {
  return patterns.map( ( pattern ) => `
    <tr class="row-${ escapeHtml( pattern.severity ) }">
      <td class="badge badge-${ escapeHtml( pattern.severity ) }">${ escapeHtml( pattern.severity ) }</td>
      <td>${ renderConfidenceBadge( pattern.confidence ) }</td>
      <td>${ escapeHtml( CATEGORY_LABELS[ pattern.category ] || pattern.category ) }</td>
      <td>${ pattern.occurrenceCount }</td>
      <td>${ pattern.totalPageCount }</td>
      <td class="url">${ escapeHtml( pattern.targetTemplate ) }</td>
      <td>${ escapeHtml( pattern.messageTemplate ) }</td>
    </tr>` ).join( "" );
}

function writeHtmlReport( filePath, { issues, performance, meta } ) {
  const errorCount = issues.filter( ( i ) => i.severity === "error" ).length,
        warningCount = issues.filter( ( i ) => i.severity === "warning" ).length,
        infoCount = issues.filter( ( i ) => i.severity === "info" ).length,
        groups = groupIssues( issues ),
        sortedGroups = [ ...groups ].sort( ( a, b ) => {
          const order = { error: 0, warning: 1, info: 2 };
          if ( order[ a.severity ] !== order[ b.severity ] ) { return order[ a.severity ] - order[ b.severity ]; }
          return b.pageCount - a.pageCount;
        } ),
        sortedPatterns = groupByPattern( groups ).sort( ( a, b ) => b.totalPageCount - a.totalPageCount ),
        distinctErrorCount = groups.filter( ( g ) => g.severity === "error" ).length,
        distinctWarningCount = groups.filter( ( g ) => g.severity === "warning" ).length,
        distinctInfoCount = groups.filter( ( g ) => g.severity === "info" ).length,
        lowConfidenceCount = groups.filter( ( g ) => g.confidence === "low" ).length;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Static site validation report</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 2rem; color: #1b1f23; background: #fff; }
  h1 { font-size: 1.4rem; margin-bottom: 0.25rem; }
  .meta { color: #57606a; margin-bottom: 1.5rem; }
  .summary { display: flex; gap: 1rem; margin-bottom: 1.5rem; }
  .summary div { padding: 0.75rem 1.25rem; border-radius: 6px; font-weight: 600; }
  .summary .errors { background: #ffebe9; color: #cf222e; }
  .summary .warnings { background: #fff8c5; color: #9a6700; }
  .summary .info { background: #ddf4ff; color: #0969da; }
  table { width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 2rem; }
  th, td { text-align: left; padding: 0.5rem 0.75rem; border-bottom: 1px solid #d0d7de; font-size: 0.9rem; overflow-wrap: break-word; }
  th { background: #f6f8fa; }
  .url { font-family: ui-monospace, monospace; word-break: break-all; }
  .context { margin-top: 0.35rem; font-size: 0.8rem; color: #57606a; font-style: italic; }
  .badge { text-transform: uppercase; font-size: 0.7rem; font-weight: 700; padding: 0.15rem 0.5rem; border-radius: 4px; }
  .badge-error { background: #ffebe9; color: #cf222e; }
  .badge-warning { background: #fff8c5; color: #9a6700; }
  .badge-info { background: #ddf4ff; color: #0969da; }
  .badge-confidence-high { background: #dafbe1; color: #1a7f37; }
  .badge-confidence-low { background: #f6f8fa; color: #57606a; }
  .badge-confidence-mixed { background: #fbefff; color: #8250df; }
  .perf-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
  .perf-grid div { background: #f6f8fa; border-radius: 6px; padding: 0.75rem 1rem; }
  .perf-grid .label { font-size: 0.75rem; color: #57606a; text-transform: uppercase; }
  .perf-grid .value { font-size: 1.1rem; font-weight: 600; }
</style>
</head>
<body>
  <h1>Static site validation report</h1>
  <p class="meta">${ escapeHtml( meta.startUrl ) } &middot; ${ meta.pagesCrawled } pages crawled in ${ meta.elapsedSeconds }s</p>

  <div class="summary">
    <div class="errors">${ errorCount } error${ errorCount === 1 ? "" : "s" } occurrence${ errorCount === 1 ? "" : "s" } (${ distinctErrorCount } distinct)</div>
    <div class="warnings">${ warningCount } warning${ warningCount === 1 ? "" : "s" } occurrence${ warningCount === 1 ? "" : "s" } (${ distinctWarningCount } distinct)</div>
    <div class="info">${ infoCount } info occurrence${ infoCount === 1 ? "" : "s" } (${ distinctInfoCount } distinct)</div>
  </div>
  ${ lowConfidenceCount > 0 ? `<p class="meta">${ lowConfidenceCount } of the distinct issues below are low-confidence (bot/WAF-style status codes) and need manual verification &mdash; see the confidence column.</p>` : "" }

  ${ performance ? `
  <h2>Performance</h2>
  <div class="perf-grid">
    <div><div class="label">Unique assets transferred</div><div class="value">${ formatBytes( performance.totalBytes ) }</div></div>
    <div><div class="label">CSS</div><div class="value">${ formatBytes( performance.cssBytes ) }</div></div>
    <div><div class="label">JS</div><div class="value">${ formatBytes( performance.jsBytes ) }</div></div>
    <div><div class="label">Requests</div><div class="value">${ performance.requestCount }</div></div>
    <div><div class="label">Median page weight</div><div class="value">${ formatBytes( performance.medianPageBytes ) }</div></div>
    ${ performance.heaviestPage ? `<div><div class="label">Heaviest page</div><div class="value">${ formatBytes( performance.heaviestPage.bytes ) }</div></div>` : "" }
    ${ performance.largestImage ? `<div><div class="label">Largest image</div><div class="value">${ formatBytes( performance.largestImage.bytes ) }</div></div>` : "" }
  </div>` : "" }

  ${ sortedPatterns.length > 0 ? `
  <h2>Patterns</h2>
  <p class="meta">${ sortedPatterns.length } group${ sortedPatterns.length === 1 ? "" : "s" } of distinct issues that share the same URL/message shape (e.g. one bug across many slugs) &mdash; a likely single root cause each</p>
  <table>
    <colgroup>
      <col style="width: 6%"><col style="width: 8%"><col style="width: 10%">
      <col style="width: 8%"><col style="width: 6%"><col style="width: 31%"><col style="width: 31%">
    </colgroup>
    <thead><tr><th>Severity</th><th>Confidence</th><th>Category</th><th>Distinct issues</th><th>Pages</th><th>Target pattern</th><th>Message pattern</th></tr></thead>
    <tbody>${ renderPatternRows( sortedPatterns ) }</tbody>
  </table>` : "" }

  <h2>Issues</h2>
  <p class="meta">${ sortedGroups.length } distinct issue${ sortedGroups.length === 1 ? "" : "s" } across ${ issues.length } occurrence${ issues.length === 1 ? "" : "s" }</p>
  ${ sortedGroups.length === 0 ? "<p>No issues found.</p>" : `
  <table>
    <colgroup>
      <col style="width: 7%"><col style="width: 9%"><col style="width: 11%">
      <col style="width: 7%"><col style="width: 33%"><col style="width: 33%">
    </colgroup>
    <thead><tr><th>Severity</th><th>Confidence</th><th>Category</th><th>Pages</th><th>Example page</th><th>Message</th></tr></thead>
    <tbody>${ renderIssueRows( sortedGroups ) }</tbody>
  </table>` }
</body>
</html>
`;

  fs.writeFileSync( filePath, html );
}

module.exports = writeHtmlReport;
