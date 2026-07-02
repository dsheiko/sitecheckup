"use strict";

const fs = require( "fs" );

function writeJsonReport( filePath, { issues, performance, meta } ) {
  const report = {
    meta,
    performance,
    summary: {
      errors: issues.filter( ( i ) => i.severity === "error" ).length,
      warnings: issues.filter( ( i ) => i.severity === "warning" ).length,
      info: issues.filter( ( i ) => i.severity === "info" ).length,
    },
    issues,
  };

  fs.writeFileSync( filePath, JSON.stringify( report, null, 2 ) + "\n" );
}

module.exports = writeJsonReport;
