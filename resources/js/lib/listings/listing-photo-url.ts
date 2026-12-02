/** Keep external, local preview, and test fixture URLs intact. */
export function listingPhotoUrl(src: string, size: 'thumb' | 'detail'): string {
  return /^\/api\/v1\/media\/[1-9]\d*$/.test(src) ? `${src}?size=${size}` : src;
}
