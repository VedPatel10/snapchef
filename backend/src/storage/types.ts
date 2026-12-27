/** Where photos live. Local disk in development, S3 in production. */
export interface Storage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Returns null when the key does not exist. */
  get(key: string): Promise<Buffer | null>;
  exists(key: string): Promise<boolean>;
  /** A URL the browser can load the object from. */
  url(key: string): Promise<string>;
}
