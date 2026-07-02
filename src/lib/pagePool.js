"use strict";

class PagePool {
  constructor( browser, concurrency = 2, opts = {} ) {
    this.browser = browser;
    this.concurrency = Math.max( 1, concurrency );
    this.active = 0;
    this.waiters = [];
    this.onProgress = opts.onProgress || ( () => {} );
    this.total = 0;
    this.completed = 0;
  }

  async acquireSlot() {
    if ( this.active < this.concurrency ) {
      this.active++;
      return;
    }
    await new Promise( ( resolve ) => this.waiters.push( resolve ) );
    this.active++;
  }

  releaseSlot() {
    this.active--;
    const next = this.waiters.shift();
    if ( next ) { next(); }
  }

  async withPage( fn, label ) {
    this.total++;
    this.onProgress( { completed: this.completed, total: this.total, label } );
    await this.acquireSlot();
    let page = null;
    try {
      page = await this.browser.newPage();
      return await fn( page );
    } finally {
      if ( page ) {
        try { await page.close(); } catch ( e ) { /* already closed */ }
      }
      this.releaseSlot();
      this.completed++;
      this.onProgress( { completed: this.completed, total: this.total, label } );
    }
  }

  async withSlot( fn, label ) {
    this.total++;
    this.onProgress( { completed: this.completed, total: this.total, label } );
    await this.acquireSlot();
    try {
      return await fn();
    } finally {
      this.releaseSlot();
      this.completed++;
      this.onProgress( { completed: this.completed, total: this.total, label } );
    }
  }
}

module.exports = PagePool;
