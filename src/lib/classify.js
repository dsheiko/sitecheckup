"use strict";

const EXTENSION_CONTENT_TYPES = {
        html: [ "text/html" ],
        htm: [ "text/html" ],
        css: [ "text/css" ],
        js: [ "application/javascript", "text/javascript", "application/x-javascript" ],
        mjs: [ "application/javascript", "text/javascript", "application/x-javascript" ],
        json: [ "application/json" ],
        png: [ "image/png" ],
        jpg: [ "image/jpeg" ],
        jpeg: [ "image/jpeg" ],
        gif: [ "image/gif" ],
        webp: [ "image/webp" ],
        avif: [ "image/avif" ],
        svg: [ "image/svg+xml" ],
        ico: [ "image/x-icon", "image/vnd.microsoft.icon" ],
        woff: [ "font/woff", "application/font-woff" ],
        woff2: [ "font/woff2", "application/font-woff2" ],
        ttf: [ "font/ttf", "application/x-font-ttf", "font/sfnt" ],
        eot: [ "application/vnd.ms-fontobject" ],
        pdf: [ "application/pdf" ],
        zip: [ "application/zip", "application/x-zip-compressed" ],
        mp3: [ "audio/mpeg" ],
        mp4: [ "video/mp4" ],
        webm: [ "video/webm" ],
        webmanifest: [ "application/manifest+json" ],
      },

      IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg|ico)$/i,
      FONT_EXT = /\.(woff2?|ttf|eot)$/i,
      VIDEO_EXT = /\.(mp4|webm|mov|avi)$/i,
      EMBED_EXT = /\.(pdf|zip|mp3|mp4|svg)$/i,

      getExtension = ( url ) => {
        const path = url.split( /[?#]/ )[ 0 ],
              match = /\.([a-z0-9]+)$/i.exec( path );
        return match ? match[ 1 ].toLowerCase() : null;
      },

      expectedContentTypes = ( url ) => {
        const ext = getExtension( url );
        return ext && EXTENSION_CONTENT_TYPES[ ext ] ? EXTENSION_CONTENT_TYPES[ ext ] : null;
      },

      contentTypeMatches = ( actual, expectedList ) => {
        if ( !actual || !expectedList ) { return true; }
        const mime = actual.split( ";" )[ 0 ].trim().toLowerCase();
        return expectedList.some( ( expected ) => mime === expected );
      },

      classifyNavigationError = ( message ) => {
        if ( !message ) { return "dead"; }
        if ( /timeout/i.test( message ) ) { return "timeout"; }
        if ( /ERR_TOO_MANY_REDIRECTS/i.test( message ) ) { return "circular"; }
        if ( /ERR_CERT|ERR_SSL|SSL_PROTOCOL_ERROR/i.test( message ) ) { return "ssl"; }
        if ( /ERR_NAME_NOT_RESOLVED|ENOTFOUND/i.test( message ) ) { return "dns"; }
        return "dead";
      };

module.exports = {
  getExtension,
  expectedContentTypes,
  contentTypeMatches,
  classifyNavigationError,
  IMAGE_EXT,
  FONT_EXT,
  VIDEO_EXT,
  EMBED_EXT,
};
