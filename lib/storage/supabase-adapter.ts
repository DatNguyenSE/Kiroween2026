import "server-only";
import fs from "node:fs/promises";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ReadTarget, StorageAdapter, UploadTarget } from "./adapter";

/**
 * Supabase Storage, private bucket. Uses the service role key on the server
 * only; the browser receives a single-use signed upload URL and short-lived
 * signed read URLs (Requirement 15.3, 15.4).
 */
export class SupabaseStorageAdapter implements StorageAdapter {
  readonly name = "supabase" as const;
  private client: SupabaseClient;

  constructor(url: string, serviceRoleKey: string, private bucket: string) {
    this.client = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  async createUploadTarget(input: { pathname: string; contentType: string }): Promise<UploadTarget> {
    const { data, error } = await this.client.storage.from(this.bucket).createSignedUploadUrl(input.pathname);
    if (error || !data) throw new Error(`Could not create an upload URL (${error?.message ?? "unknown"}).`);
    return {
      method: "PUT",
      url: data.signedUrl,
      headers: { "content-type": input.contentType, "x-upsert": "false" },
    };
  }

  async stat(pathname: string): Promise<number | null> {
    const slash = pathname.lastIndexOf("/");
    const dir = pathname.slice(0, slash);
    const name = pathname.slice(slash + 1);
    const { data, error } = await this.client.storage.from(this.bucket).list(dir, { search: name, limit: 10 });
    if (error || !data) return null;
    const hit = data.find((o) => o.name === name);
    const size = (hit?.metadata as { size?: number } | undefined)?.size;
    return typeof size === "number" ? size : hit ? 0 : null;
  }

  async download(pathname: string, localPath: string): Promise<void> {
    const { data, error } = await this.client.storage.from(this.bucket).download(pathname);
    if (error || !data) throw new Error(`Could not read the uploaded file (${error?.message ?? "unknown"}).`);
    await fs.writeFile(localPath, Buffer.from(await data.arrayBuffer()));
  }

  async uploadFile(pathname: string, localPath: string, contentType: string): Promise<void> {
    const body = await fs.readFile(localPath);
    const { error } = await this.client.storage.from(this.bucket).upload(pathname, body, { contentType, upsert: true });
    if (error) throw new Error(`Could not store the processed file (${error.message}).`);
  }

  async readTarget(pathname: string, ttlSeconds: number): Promise<ReadTarget> {
    const { data, error } = await this.client.storage.from(this.bucket).createSignedUrl(pathname, ttlSeconds);
    if (error || !data) throw new Error(`Could not sign the media URL (${error?.message ?? "unknown"}).`);
    return { kind: "redirect", url: data.signedUrl };
  }

  async delete(pathnames: string[]): Promise<void> {
    if (pathnames.length === 0) return;
    const { error } = await this.client.storage.from(this.bucket).remove(pathnames);
    if (error) throw new Error(`Storage delete failed (${error.message}).`);
  }
}
