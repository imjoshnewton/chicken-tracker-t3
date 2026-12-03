/** Content types a photo may be uploaded as, with the file extension each is stored under. */
export const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

export const UPLOADABLE_IMAGE_TYPES: readonly string[] = Object.keys(IMAGE_EXTENSIONS);

/** The stored extension for an uploadable content type, or null when the type isn't uploadable. */
export function imageExtension(contentType: string): string | null {
  return Object.prototype.hasOwnProperty.call(IMAGE_EXTENSIONS, contentType) ? IMAGE_EXTENSIONS[contentType]! : null;
}
