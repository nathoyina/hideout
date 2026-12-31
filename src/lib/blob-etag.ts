/** Blob reads can return a weak ETag (`W/"..."`), which conditional writes reject. */
export function matchEtag(etag: string): string {
  return etag.trim().replace(/^W\//, "");
}
