// Client-side IndexedDB vault for storing rendered high-res WebM/MP4 video blobs,
// uploaded audio files, and syncing video metadata per user account so users can replay
// and re-download their generated 480p / 720p / 1080p / 4K lyric videos anytime.

import type { SavedLyricVideo } from "./types";

const DB_NAME = "lyrica_studio_vault_v1";
const BLOB_STORE = "video_blobs";
const META_STORE = "video_metadata";

function openVault(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(BLOB_STORE)) {
        db.createObjectStore(BLOB_STORE);
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        const store = db.createObjectStore(META_STORE, { keyPath: "id" });
        store.createIndex("by_user", "userId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function storeVideoAssetInVault(
  meta: SavedLyricVideo,
  videoBlob?: Blob | null
): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  const db = await openVault();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([META_STORE, BLOB_STORE], "readwrite");
    tx.objectStore(META_STORE).put(meta);
    if (videoBlob) {
      tx.objectStore(BLOB_STORE).put(videoBlob, meta.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadVideoBlobFromVault(videoId: string): Promise<Blob | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  try {
    const db = await openVault();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(BLOB_STORE, "readonly");
      const req = tx.objectStore(BLOB_STORE).get(videoId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return blob;
  } catch {
    return null;
  }
}

export async function listVaultVideosForUser(userId: string): Promise<SavedLyricVideo[]> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return [];
  try {
    const db = await openVault();
    const items = await new Promise<SavedLyricVideo[]>((resolve, reject) => {
      const tx = db.transaction(META_STORE, "readonly");
      const idx = tx.objectStore(META_STORE).index("by_user");
      const req = idx.getAll(IDBKeyRange.only(userId));
      req.onsuccess = () => resolve((req.result as SavedLyricVideo[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function deleteVaultVideo(videoId: string): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await openVault();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([META_STORE, BLOB_STORE], "readwrite");
      tx.objectStore(META_STORE).delete(videoId);
      tx.objectStore(BLOB_STORE).delete(videoId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}
