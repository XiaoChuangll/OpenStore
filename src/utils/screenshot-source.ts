const SCREENSHOT_CDN_RE =
  /^https:\/\/[a-z0-9.-]*dbankcdn\.com\/application\/screenshut[A-Za-z0-9]*\//i;

export const isDirectScreenshotUrl = (url: string) =>
  SCREENSHOT_CDN_RE.test(String(url || '').trim());

export const screenshotProxyUrl = (url: string) =>
  url ? `/api/screenshot?url=${encodeURIComponent(url)}` : '';

export const resolveScreenshotSrc = (url: string, proxied: Set<string>) => {
  const value = String(url || '').trim();
  if (!value) return '';
  if (!isDirectScreenshotUrl(value) || proxied.has(value)) {
    return screenshotProxyUrl(value);
  }
  return value;
};

export const useScreenshotProxyFallback = (url: string, proxied: Set<string>) => {
  const value = String(url || '').trim();
  if (!isDirectScreenshotUrl(value) || proxied.has(value)) return false;
  proxied.add(value);
  return true;
};
