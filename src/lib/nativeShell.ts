/**
 * True when this page is shown inside the WeFit mobile app. The app injects
 * `__WEFIT_EMBED__` before the page loads and supplies its own navigation,
 * header and coach, so the web chrome is hidden.
 */
export const isEmbeddedInApp =
  typeof window !== "undefined" && (window as unknown as { __WEFIT_EMBED__?: boolean }).__WEFIT_EMBED__ === true;
