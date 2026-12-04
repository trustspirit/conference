import '@testing-library/jest-dom/vitest'

// jsdom does not implement HTMLDialogElement.showModal/close — polyfill for trust-ui-react Dialog.
// Skipped for node-environment suites (e.g. the firestore.rules tests), which have no DOM.
if (typeof HTMLDialogElement !== 'undefined') {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.open = false
    }
  }
}

// jsdom has no matchMedia; queries never match, so components render their phone layout.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {}
    }) as unknown as MediaQueryList
}
