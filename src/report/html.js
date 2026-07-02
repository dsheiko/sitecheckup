"use strict";

const fs = require( "fs" );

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

function renderIssueRows( issues ) {
  return issues.map( ( issue ) => `
    <tr class="row-${ escapeHtml( issue.severity ) }">
      <td class="badge badge-${ escapeHtml( issue.severity ) }">${ escapeHtml( issue.severity ) }</td>
      <td>${ escapeHtml( CATEGORY_LABELS[ issue.category ] || issue.category ) }</td>
      <td class="url">${ escapeHtml( issue.page ) }</td>
      <td>${ escapeHtml( issue.message ) }</td>
    </tr>` ).join( "" );
}

function writeHtmlReport( filePath, { issues, performance, meta } ) {
  const errorCount = issues.filter( ( i ) => i.severity === "error" ).length,
        warningCount = issues.filter( ( i ) => i.severity === "warning" ).length,
        infoCount = issues.filter( ( i ) => i.severity === "info" ).length,
        sortedIssues = [ ...issues ].sort( ( a, b ) => {
          const order = { error: 0, warning: 1, info: 2 };
          return order[ a.severity ] - order[ b.severity ];
        } );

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
  table { width: 100%; border-collapse: collapse; margin-bottom: 2rem; }
  th, td { text-align: left; padding: 0.5rem 0.75rem; border-bottom: 1px solid #d0d7de; font-size: 0.9rem; }
  th { background: #f6f8fa; }
  .url { font-family: ui-monospace, monospace; word-break: break-all; }
  .badge { text-transform: uppercase; font-size: 0.7rem; font-weight: 700; padding: 0.15rem 0.5rem; border-radius: 4px; }
  .badge-error { background: #ffebe9; color: #cf222e; }
  .badge-warning { background: #fff8c5; color: #9a6700; }
  .badge-info { background: #ddf4ff; color: #0969da; }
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
    <div class="errors">${ errorCount } error${ errorCount === 1 ? "" : "s" }</div>
    <div class="warnings">${ warningCount } warning${ warningCount === 1 ? "" : "s" }</div>
    <div class="info">${ infoCount } info</div>
  </div>

  ${ performance ? `
  <h2>Performance</h2>
  <div class="perf-grid">
    <div><div class="label">Total transferred</div><div class="value">${ formatBytes( performance.totalBytes ) }</div></div>
    <div><div class="label">CSS</div><div class="value">${ formatBytes( performance.cssBytes ) }</div></div>
    <div><div class="label">JS</div><div class="value">${ formatBytes( performance.jsBytes ) }</div></div>
    <div><div class="label">Requests</div><div class="value">${ performance.requestCount }</div></div>
    ${ performance.largestImage ? `<div><div class="label">Largest image</div><div class="value">${ formatBytes( performance.largestImage.bytes ) }</div></div>` : "" }
  </div>` : "" }

  <h2>Issues</h2>
  ${ sortedIssues.length === 0 ? "<p>No issues found.</p>" : `
  <table>
    <thead><tr><th>Severity</th><th>Category</th><th>Page</th><th>Message</th></tr></thead>
    <tbody>${ renderIssueRows( sortedIssues ) }</tbody>
  </table>` }
</body>
</html>
`;

  fs.writeFileSync( filePath, html );
}

module.exports = writeHtmlReport;
