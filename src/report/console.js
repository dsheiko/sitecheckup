"use strict";

const { truncateUrl } = require( "../lib/urls" );

const CATEGORY_ORDER = [
        "http", "links", "external-links", "images", "video",
        "css", "javascript", "fonts", "icons", "opengraph", "canonical", "embeds",
      ],

      CATEGORY_LABELS = {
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
      },

      SEVERITY_ICON = { error: "✗", warning: "⚠", info: "ℹ" };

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

function printPerformance( performance ) {
  console.log( "\nPerformance" );
  console.log( `  Total transferred: ${ formatBytes( performance.totalBytes ) }` );
  console.log( `  CSS: ${ formatBytes( performance.cssBytes ) }` );
  console.log( `  JS: ${ formatBytes( performance.jsBytes ) }` );
  console.log( `  Requests: ${ performance.requestCount }` );
  if ( performance.largestImage ) {
    console.log( `  Largest image: ${ truncateUrl( performance.largestImage.url, 60 ) } (${ formatBytes( performance.largestImage.bytes ) })` );
  }
}

function printReport( { issues, performance, meta } ) {
  const byCategory = new Map();

  for ( const issue of issues ) {
    if ( !byCategory.has( issue.category ) ) { byCategory.set( issue.category, [] ); }
    byCategory.get( issue.category ).push( issue );
  }

  for ( const category of CATEGORY_ORDER ) {
    const categoryIssues = byCategory.get( category );
    if ( !categoryIssues || categoryIssues.length === 0 ) { continue; }

    console.log( `\n${ CATEGORY_LABELS[ category ] || category }` );
    for ( const issue of categoryIssues ) {
      const icon = SEVERITY_ICON[ issue.severity ] || "-";
      console.log( `  ${ icon } ${ truncateUrl( issue.page, 45 ) } — ${ issue.message }` );
    }
  }

  if ( performance ) { printPerformance( performance ); }

  const errorCount = issues.filter( ( i ) => i.severity === "error" ).length,
        warningCount = issues.filter( ( i ) => i.severity === "warning" ).length,
        infoCount = issues.filter( ( i ) => i.severity === "info" ).length;

  console.log( `\n${ meta.pagesCrawled } pages crawled in ${ meta.elapsedSeconds }s` );
  console.log( `Summary: ${ errorCount } error${ errorCount === 1 ? "" : "s" }, ${ warningCount } warning${ warningCount === 1 ? "" : "s" }, ${ infoCount } info` );
}

module.exports = { printReport, formatBytes };
