import { ProductInputError } from "./product-validation";

export const PHOTO_BUCKET = "fgm-product-photos";
export const MAX_PHOTOS = 6;
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const MAX_STORED_BYTES = 2 * 1024 * 1024;

export async function prepareProductPhoto(file: File): Promise<Blob> {
  if (file.size > MAX_SOURCE_BYTES)
    throw new ProductInputError("Choose a photo smaller than 12 MB.");
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const signature = String.fromCharCode(...bytes);
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = signature.startsWith("\x89PNG\r\n\x1a\n");
  const webp = signature.startsWith("RIFF") && signature.slice(8) === "WEBP";
  if (!jpeg && !png && !webp)
    throw new ProductInputError("Choose a JPEG, PNG or WebP photo.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new ProductInputError(
      "This photo could not be opened. Choose another file.",
    );
  }
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context)
      throw new ProductInputError(
        "Photo processing is unavailable in this browser.",
      );
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.82),
    );
    if (!blob || blob.type !== "image/webp" || blob.size > MAX_STORED_BYTES)
      throw new ProductInputError(
        "This photo could not be compressed below 2 MB. Choose a smaller photo.",
      );
    return blob;
  } finally {
    bitmap.close();
  }
}

// Keep binary photos out of localStorage so demo listings stay small.
async function demoPhotos(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("fgm-product-photos", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("photos");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(
        new ProductInputError("Photo storage is unavailable in this browser."),
      );
  });
}

async function photoTransaction<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await demoPhotos();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction("photos", mode);
      const request = operation(transaction.objectStore("photos"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () =>
        reject(
          new ProductInputError(
            "Photo storage is full or unavailable. Try a smaller photo.",
          ),
        );
      transaction.onerror = () =>
        reject(
          new ProductInputError("Could not save the photo in this browser."),
        );
    });
  } finally {
    database.close();
  }
}

export const storeDemoPhoto = (path: string, blob: Blob) =>
  photoTransaction("readwrite", (store) => store.put(blob, path));
export const readDemoPhoto = (path: string) =>
  photoTransaction<Blob | undefined>("readonly", (store) => store.get(path));
export const deleteDemoPhoto = (path: string) =>
  photoTransaction("readwrite", (store) => store.delete(path));
