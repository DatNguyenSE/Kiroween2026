import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import type { ReadTarget, StorageAdapter, UploadTarget } from "./adapter";

/** Development storage under .local-storage/. Never exposed as a static path. */
export class LocalStorageAdapter implements StorageAdapter {
  readonly name = "local" as const;
  readonly root: string;

  constructor(root = process.env.LOCAL_STORAGE_DIR ?? path.join(process.cwd(), ".local-storage")) {
    this.root = root;
  }

  resolve(pathname: string): string {
    const full = path.resolve(this.root, pathname);
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Invalid storage path.");
    return full;
  }

  async createUploadTarget(input: { pathname: string; contentType: string; assetId: string; secret: string }): Promise<UploadTarget> {
    const qs = new URLSearchParams({ asset: input.assetId, secret: input.secret });
    return { method: "PUT", url: `/api/uploads/local?${qs.toString()}`, headers: { "content-type": input.contentType } };
  }

  async stat(pathname: string): Promise<number | null> {
    try {
      return (await fs.stat(this.resolve(pathname))).size;
    } catch {
      return null;
    }
  }

  async writeBytes(pathname: string, bytes: Uint8Array): Promise<void> {
    const full = this.resolve(pathname);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, bytes);
  }

  async download(pathname: string, localPath: string): Promise<void> {
    await fs.copyFile(this.resolve(pathname), localPath);
  }

  async uploadFile(pathname: string, localPath: string): Promise<void> {
    const full = this.resolve(pathname);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.copyFile(localPath, full);
  }

  async readTarget(pathname: string): Promise<ReadTarget> {
    return { kind: "local", filePath: this.resolve(pathname) };
  }

  async delete(pathnames: string[]): Promise<void> {
    for (const p of pathnames) {
      await fs.rm(this.resolve(p), { force: true });
    }
  }
}
