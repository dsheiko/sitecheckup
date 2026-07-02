"use strict";

const normalizeLink = ( link ) => link
        .replace( /#.*$/, "" )
        .replace( /\?.*$/, "" )
        .replace( /([^:])\/\/+/g, "$1/" )
        .replace( /\/$/, "" ),

      getFragment = ( link ) => {
        const match = /#(.+)$/.exec( link );
        return match ? match[ 1 ] : null;
      },

      truncateUrl = ( url, max = 55 ) => {
        if ( url.length <= max ) { return url; }
        const half = Math.floor( ( max - 3 ) / 2 );
        return url.slice( 0, half ) + "..." + url.slice( -half );
      },

      resolveUrl = ( href, baseUrl ) => {
        try {
          return new URL( href, baseUrl ).href;
        } catch ( e ) {
          return null;
        }
      },

      toOrigin = ( url ) => {
        try {
          const parsed = new URL( url );
          return `${ parsed.protocol }//${ parsed.host }`;
        } catch ( e ) {
          return null;
        }
      },

      isSameOrigin = ( url, origin ) => toOrigin( url ) === origin,

      isHttpUrl = ( url ) => /^https?:\/\//i.test( url );

module.exports = {
  normalizeLink,
  getFragment,
  truncateUrl,
  resolveUrl,
  toOrigin,
  isSameOrigin,
  isHttpUrl,
};
