// Registers @testing-library/jest-dom's matchers (toHaveTextContent etc.)
// with vitest's expect, including their types.
import '@testing-library/jest-dom/vitest';

// jsdom has no matchMedia. The width queries the app asks (the map's lg;
// UI SDK's for a sheet, which a dialog or a menu becomes on a phone) are
// answered for the window's width, jsdom's 1024px unless a test sets
// innerWidth, so the tests see the desktop layout. Nothing changes after: a
// test that resizes renders afresh.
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
// on every navigation to restore the scroll position. jsdom has no
// scrollIntoView at all; UI SDK's menus call it on the item they highlight.
if (typeof window !== 'undefined') {
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
}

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
