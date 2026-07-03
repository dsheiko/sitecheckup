"use strict";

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

module.exports = { formatBytes };
