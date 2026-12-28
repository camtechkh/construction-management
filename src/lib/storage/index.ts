import "server-only";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { del, get, head, put } from "@vercel/blob";
import { AppError } from "@/lib/errors";

// Files are kept in a private Vercel Blob store: the database holds only their key, and they
// are always read through the app, which checks who is asking. On a developer's computer
// without a token they go into the .storage folder instead.
const token = () => process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL = path.join(process.cwd(), ".storage");
const local = (key: string) => {
  const file = path.resolve(/* turbopackIgnore: true */ LOCAL, key);
  if (!file.startsWith(LOCAL + path.sep)) throw new AppError("NOT_FOUND");
  return file;
};
export const storageReady = () => !!token() || !process.env.VERCEL;
export const storageName = () => (token() ? "Vercel Blob" : "local");

export async function saveFile(key: string, data: Buffer, contentType: string) {
  if (token()) {
    const r = await put(key, data, { access: "private", contentType, token: token(), addRandomSuffix: false });
    return r.url;
  }
  if (!storageReady()) throw new AppError("NO_STORAGE");
  await mkdir(path.dirname(local(key)), { recursive: true });
  await writeFile(local(key), data);
  return null;
}

export async function readStored(key: string): Promise<Buffer | null> {
  if (token()) {
    const r = await get(key, { access: "private", token: token() });
    return r?.stream ? Buffer.from(await new Response(r.stream).arrayBuffer()) : null;
  }
  return readFile(local(key)).catch(() => null);
}

export async function fileExists(key: string) {
  if (key.startsWith("static:")) return true;
  if (token()) return head(key, { token: token() }).then(() => true, () => false);
  return stat(local(key)).then(() => true, () => false);
}

export async function deleteFile(key: string) {
  if (key.startsWith("static:")) return;
  if (token()) await del(key, { token: token() });
  else await rm(local(key), { force: true });
}

/** What a file really is, from its first bytes. The name and type sent by the browser prove nothing. */
export function sniff(data: Buffer, name: string): string | null {
  const starts = (...bytes: number[]) => bytes.every((b, i) => data[i] === b);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (data.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (starts(0x50, 0x4b, 0x03, 0x04) && /\.xlsx$/i.test(name)) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (starts(0xd0, 0xcf, 0x11, 0xe0) && /\.xls$/i.test(name)) return "application/vnd.ms-excel";
  return null;
}
/** Vercel accepts request bodies up to 4.5 MB. */
export const MAX_FILE = 4 * 1024 * 1024;
