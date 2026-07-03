"use strict";

const { tierFor } = require( "./tier" );

const SAMPLE_PAGES_LIMIT = 5;

// Template-driven sites repeat the same bug (a dead social link in the footer, a
// missing font referenced by a shared stylesheet, ...) on every page that uses the
// template. Reporting one row per page buries the handful of real, distinct problems
// under thousands of duplicates. Grouping collapses those into one row per distinct
// problem, with a count of how many pages it actually affects.
function groupIssues( issues ) {
  const groups = new Map();

  for ( const issue of issues ) {
    const key = `${ issue.category }|${ issue.severity }|${ issue.message }|${ issue.target }`;
    let group = groups.get( key );

    if ( !group ) {
      group = {
        category: issue.category,
        severity: issue.severity,
        // "high" means the underlying check result is deterministic (a 404, a missing
        // file); "low" means it comes from a status (401/403/429/999) that anti-bot/WAF
        // protection commonly returns for pages that actually exist, so it needs a human
        // to verify before treating it as a real defect.
        confidence: issue.confidence || "high",
        // See tier.js — collapses severity+confidence into one triage signal.
        tier: tierFor( issue.severity, issue.confidence || "high" ),
        // "site" means the target is crytek.com itself (however it's addressed —
        // www, a subdomain, a stale non-www link); "external" is a genuine third
        // party. Only "links" and "external-links" set this — a broken link back at
        // your own domain is a very different problem than a dead third-party page,
        // even though both can surface as the same severity/tier.
        scope: issue.scope,
        message: issue.message,
        target: issue.target,
        meta: issue.meta,
        pageCount: 0,
        pages: [],
        // Sample of the offending link's visible text/outerHTML per page, so a reader can
        // find the source of a broken link without grepping the whole content tree.
        contexts: [],
      };
      groups.set( key, group );
    }

    group.pageCount++;
    if ( group.pages.length < SAMPLE_PAGES_LIMIT ) {
      group.pages.push( issue.page );
      if ( issue.meta && ( issue.meta.snippet || issue.meta.html ) ) {
        group.contexts.push( { page: issue.page, text: issue.meta.snippet || null, html: issue.meta.html || null } );
      }
    }
  }

  return Array.from( groups.values() );
}

module.exports = groupIssues;
