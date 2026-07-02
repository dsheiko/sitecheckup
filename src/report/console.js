"use strict";

const { truncateUrl } = require( "../lib/urls" ),
      groupIssues = require( "../lib/groupIssues" );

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
  console.log( `  Unique assets transferred: ${ formatBytes( performance.totalBytes ) }` );
  console.log( `  CSS: ${ formatBytes( performance.cssBytes ) }` );
  console.log( `  JS: ${ formatBytes( performance.jsBytes ) }` );
  console.log( `  Requests: ${ performance.requestCount }` );
  console.log( `  Median page weight: ${ formatBytes( performance.medianPageBytes ) }` );
  if ( performance.heaviestPage ) {
    console.log( `  Heaviest page: ${ truncateUrl( performance.heaviestPage.page, 60 ) } (${ formatBytes( performance.heaviestPage.bytes ) })` );
  }
  if ( performance.largestImage ) {
    console.log( `  Largest image: ${ truncateUrl( performance.largestImage.url, 60 ) } (${ formatBytes( performance.largestImage.bytes ) })` );
  }
}

function countBySeverity( groups ) {
  return {
    error: groups.filter( ( g ) => g.severity === "error" ).length,
    warning: groups.filter( ( g ) => g.severity === "warning" ).length,
    info: groups.filter( ( g ) => g.severity === "info" ).length,
  };
}

function formatCounts( counts ) {
  const parts = [];
  if ( counts.error ) { parts.push( `${ counts.error } error${ counts.error === 1 ? "" : "s" }` ); }
  if ( counts.warning ) { parts.push( `${ counts.warning } warning${ counts.warning === 1 ? "" : "s" }` ); }
  if ( counts.info ) { parts.push( `${ counts.info } info` ); }
  return parts.join( ", " );
}

function categorySeverityIcon( counts ) {
  if ( counts.error ) { return SEVERITY_ICON.error; }
  if ( counts.warning ) { return SEVERITY_ICON.warning; }
  return SEVERITY_ICON.info;
}

function printReport( { issues, performance, meta }, { jsonFile, htmlFile } = {} ) {
  const grouped = groupIssues( issues ),
        byCategory = new Map();

  for ( const group of grouped ) {
    if ( !byCategory.has( group.category ) ) { byCategory.set( group.category, [] ); }
    byCategory.get( group.category ).push( group );
  }

  console.log( "\nSummary by category" );
  for ( const category of CATEGORY_ORDER ) {
    const categoryGroups = byCategory.get( category );
    if ( !categoryGroups || categoryGroups.length === 0 ) { continue; }

    const counts = countBySeverity( categoryGroups ),
          affectedPages = categoryGroups.reduce( ( sum, g ) => sum + g.pageCount, 0 );

    console.log( `  ${ categorySeverityIcon( counts ) } ${ CATEGORY_LABELS[ category ] || category }: ${ formatCounts( counts ) } (${ affectedPages } page${ affectedPages === 1 ? "" : "s" } affected)` );
  }

  if ( performance ) { printPerformance( performance ); }

  const errorCount = issues.filter( ( i ) => i.severity === "error" ).length,
        warningCount = issues.filter( ( i ) => i.severity === "warning" ).length,
        infoCount = issues.filter( ( i ) => i.severity === "info" ).length,
        lowConfidenceCount = grouped.filter( ( g ) => g.confidence === "low" ).length;

  console.log( `\n${ meta.pagesCrawled } pages crawled in ${ meta.elapsedSeconds }s` );
  console.log( `Summary: ${ errorCount } error${ errorCount === 1 ? "" : "s" }, ${ warningCount } warning${ warningCount === 1 ? "" : "s" }, ${ infoCount } info (${ grouped.length } distinct across all severities)` );

  if ( lowConfidenceCount > 0 ) {
    console.log( `${ lowConfidenceCount } distinct issue${ lowConfidenceCount === 1 ? "" : "s" } low-confidence (bot/WAF-style status, needs manual verification)` );
  }

  if ( !jsonFile && !htmlFile && ( errorCount || warningCount || infoCount ) ) {
    console.log( "\nFor full details (per-issue breakdown with affected pages), run again with --json report.json or --html report.html" );
  }
}

module.exports = { printReport, formatBytes };
