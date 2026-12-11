import "server-only";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Local-disk storage. Files live in <project>/storage, which is outside
 * public/ so they can never be downloaded directly; recordings are streamed
 * only through the authenticated API route.
 *
 * Storage keys look like "recordings/<organizationId>/<32 hex chars>.mp3".
 * They are generated here and validated before every disk access, which
 * prevents path traversal.
 */
const STORAGE_ROOT = path.resolve(process.cwd(), "storage");
const KEY_PATTERN = /^(recordings)\/[a-f0-9]{24}\/[a-f0-9]{32}\.(mp3|wav|m4a|ogg)$/;

function resolveKey(storageKey) {
  if (typeof storageKey !== "string" || !KEY_PATTERN.test(storageKey)) {
    throw new Error("Invalid storage key");
  }
  const fullPath = path.resolve(STORAGE_ROOT, storageKey);
  if (!fullPath.startsWith(STORAGE_ROOT + path.sep)) {
    throw new Error("Invalid storage key");
  }
  return fullPath;
}

/**
 * Save a buffer under a random name.
 * @param {{ buffer: Buffer, folder: "recordings", organizationId: string, extension: string }} input
 * @returns {Promise<{ storageKey: string, sizeBytes: number }>}
 */
export async function saveFile({ buffer, folder, organizationId, extension }) {
  const name = `${crypto.randomBytes(16).toString("hex")}.${extension}`;
  const storageKey = `${folder}/${organizationId}/${name}`;
  const fullPath = resolveKey(storageKey);
  await fsp.mkdir(path.dirname(fullPath), { recursive: true });
  // "wx" fails if the file already exists, so nothing is ever overwritten.
  await fsp.writeFile(fullPath, buffer, { flag: "wx" });
  return { storageKey, sizeBytes: buffer.length };
}

/** Size and modification time, or null when the file is missing. */
export async function getFileStat(storageKey) {
  try {
    const stat = await fsp.stat(resolveKey(storageKey));
    return { sizeBytes: stat.size, modifiedAt: stat.mtime };
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/** Node.js read stream, optionally for a byte range (inclusive). */
export function getFileStream(storageKey, range) {
  const fullPath = resolveKey(storageKey);
  return range ? fs.createReadStream(fullPath, { start: range.start, end: range.end }) : fs.createReadStream(fullPath);
}

/** Absolute path, for providers that need to read the file (speech-to-text). */
export function getFilePath(storageKey) {
  return resolveKey(storageKey);
}

/** Delete a file; a missing file is not an error. */
export async function deleteFile(storageKey) {
  try {
    await fsp.unlink(resolveKey(storageKey));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
