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

      isHttpUrl = ( url ) => /^https?:\/\//i.test( url ),

      hostnameOf = ( url ) => {
        try { return new URL( url ).hostname.toLowerCase().replace( /^www\./, "" ); } catch ( e ) { return null; }
      },

      // isSameOrigin is exact (protocol+host), so a link to "crytek.com" from a site
      // crawled as "https://www.crytek.com" — or to "blog.crytek.com" — counts as a
      // different origin and gets treated as external. It's still a different origin to
      // fetch, but a defect there is self-inflicted rather than a third party's problem,
      // so callers use this looser, www/subdomain-tolerant check to flag that distinction.
      isSameSite = ( url, origin ) => {
        const targetHost = hostnameOf( url ),
              originHost = hostnameOf( origin );

        if ( !targetHost || !originHost ) { return false; }
        return targetHost === originHost || targetHost.endsWith( `.${ originHost }` ) || originHost.endsWith( `.${ targetHost }` );
      };

module.exports = {
  normalizeLink,
  getFragment,
  truncateUrl,
  resolveUrl,
  toOrigin,
  isSameOrigin,
  isHttpUrl,
  hostnameOf,
  isSameSite,
};
