import "server-only";

export interface UploadTarget {
  method: "PUT";
  url: string;
  headers: Record<string, string>;
}

export type ReadTarget = { kind: "redirect"; url: string } | { kind: "local"; filePath: string };

/**
 * Private object storage. Uploads go straight from the browser to the
 * storage target so they never pass through a size-limited function body
 * (Requirement 11.3, design.md A1/A2).
 */
export interface StorageAdapter {
  readonly name: "local" | "supabase";
  createUploadTarget(input: { pathname: string; contentType: string; assetId: string; secret: string }): Promise<UploadTarget>;
  /** Size in bytes, or null if the object does not exist. */
  stat(pathname: string): Promise<number | null>;
  download(pathname: string, localPath: string): Promise<void>;
  uploadFile(pathname: string, localPath: string, contentType: string): Promise<void>;
  readTarget(pathname: string, ttlSeconds: number): Promise<ReadTarget>;
  delete(pathnames: string[]): Promise<void>;
}

let cached: StorageAdapter | undefined;

export async function getStorage(): Promise<StorageAdapter> {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (url && key) {
    const { SupabaseStorageAdapter } = await import("./supabase-adapter");
    cached = new SupabaseStorageAdapter(url, key, process.env.SUPABASE_STORAGE_BUCKET?.trim() || "card-media");
  } else {
    if (process.env.NODE_ENV === "production" && process.env.VERCEL) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in production.");
    }
    const { LocalStorageAdapter } = await import("./local-adapter");
    cached = new LocalStorageAdapter();
  }
  return cached;
}

export function setStorageForTests(adapter: StorageAdapter | undefined): void {
  cached = adapter;
}
