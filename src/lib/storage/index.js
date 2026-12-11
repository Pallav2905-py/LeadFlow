/**
 * Storage interface used by the rest of the app.
 *
 * Today it re-exports the local-disk implementation. To move to secure object
 * storage later, write e.g. `s3-storage.js` with the same five functions and
 * change the import below; no other file needs to change.
 *
 *   saveFile({ buffer, folder, organizationId, extension }) => { storageKey, sizeBytes }
 *   getFileStream(storageKey, range?)                       => Readable
 *   getFileStat(storageKey)                                 => { sizeBytes, modifiedAt } | null
 *   getFilePath(storageKey)                                 => absolute path (local only)
 *   deleteFile(storageKey)                                  => void
 */
export { saveFile, getFileStream, getFileStat, getFilePath, deleteFile } from "./local-storage";
