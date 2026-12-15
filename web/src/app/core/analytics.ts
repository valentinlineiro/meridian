/** Fire an Umami custom event without letting Umami's DOM click-handler hijack SPA <a routerLink> navigation. */
export function trackEvent(name: string): void {
  (window as unknown as { umami?: { track?: (event: string) => void } }).umami?.track?.(name);
}
