// Registers @testing-library/jest-dom's matchers (toHaveTextContent etc.)
// with vitest's expect, including their types.
import '@testing-library/jest-dom/vitest';

// jsdom's selector engine (nwsapi 2.2.27) answers :modal and :fullscreen by
// asking jsdom's matches() again, which asks it again, until the stack
// overflows: ~100 ms a call. floating-ui asks :modal of each ancestor every
// time it places a popup (a dropdown menu, a tooltip), which held a test for
// seconds. Nothing in jsdom is modal or fullscreen.
// The server tests run in node, with no DOM at all.
if (typeof Element !== 'undefined') {
  const matches = Object.getOwnPropertyDescriptor(Element.prototype, 'matches')!.value as (
    this: Element,
    selectors: string,
  ) => boolean;
  Object.defineProperty(Element.prototype, 'matches', {
    configurable: true,
    writable: true,
    value(this: Element, selectors: string) {
      if (selectors === ':modal' || selectors === ':fullscreen') return false;
      return matches.call(this, selectors);
    },
  });
}

// jsdom has no matchMedia. The width queries the app asks (shadcn's md for
// a dialog or a drawer, a menu or a drawer; the map's lg) are answered for
// the window's width, jsdom's 1024px unless a test sets innerWidth, so the
// tests see the desktop layout. Nothing changes after: a test that resizes
// renders afresh.
// (jsdom defines window.matchMedia as an accessor that answers undefined, so
// it's replaced by defining the property, not by assigning it.)
if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  const px = (value: string, unit: string) => Number(value) * (unit === 'rem' ? 16 : 1);
  const matchMedia = (query: string) => {
    const width = window.innerWidth;
    const min = /min-width:\s*([\d.]+)(px|rem)/.exec(query);
    const max = /max-width:\s*([\d.]+)(px|rem)/.exec(query);
    const matches = (!min || width >= px(min[1], min[2])) && (!max || width <= px(max[1], max[2]));
    return {
      matches,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as MediaQueryList;
  };
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
}

// jsdom's window.scrollTo only logs "Not implemented"; the router calls it
// on every navigation to restore the scroll position.
if (typeof window !== 'undefined') window.scrollTo = () => {};

// jsdom's Blob (and File) has no arrayBuffer(), which the page photos'
// upload reads to hash each photo; FileReader reads it as a browser would.
if (typeof Blob !== 'undefined' && !Reflect.has(Blob.prototype, 'arrayBuffer')) {
  Object.defineProperty(Blob.prototype, 'arrayBuffer', {
    value(this: Blob) {
      return new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(this);
      });
    },
  });
}
