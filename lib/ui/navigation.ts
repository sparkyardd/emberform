export const NAVIGATION_START_EVENT = "emberform:navigation-start";

export function isInternalNavigationTarget(
  targetUrl: string,
  currentUrl: string,
): boolean {
  try {
    const target = new URL(targetUrl, currentUrl);
    const current = new URL(currentUrl);

    if (target.origin !== current.origin) return false;
    if (target.pathname === current.pathname && target.search === current.search) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export function navigateWithLoading(href: string): void {
  if (typeof window === "undefined") return;

  window.dispatchEvent(
    new CustomEvent(NAVIGATION_START_EVENT, {
      detail: { href },
    }),
  );
}
