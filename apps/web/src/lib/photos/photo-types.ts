// The photos of encrypted records (meals, ひとりごと): each is an encrypted
// blob under a key of its own, kept inside its record, so whoever reads the
// record can open its photos, and the server keeps bytes it cannot read.

export interface StoredPhoto {
  /** The blob's id (`/api/v1/blobs/{id}`). */
  id: string
  /** The blob's key, base64. */
  key: string
  type: string
}

/** A photo as a page shows it. */
export interface PhotoView {
  id: string
  /** `sealed-photo:<record>/<photo>`: opened by the records' `photoUrl`. */
  url: string
}

/** The encrypted photos on the server (`/api/v1/blobs`). */
export interface SealedBlobs {
  put: (id: string, bytes: Uint8Array) => Promise<void>
  get: (id: string) => Promise<Uint8Array>
  remove: (id: string) => Promise<void>
}

/** Encrypts one photo under a key of its own. */
export interface PhotoCipher {
  seal: (bytes: Uint8Array, ad: string) => { key: string; data: Uint8Array }
  open: (key: string, data: Uint8Array, ad: string) => Uint8Array
}

/** A record that has photos. */
export interface WithPhotos {
  photos: StoredPhoto[]
  updatedAt: number
}

/** The `sealed-photo:` URL of a record's photo. */
export const sealedPhotoUrl = (recordId: string, photoId: string) =>
  `sealed-photo:${recordId}/${photoId}`

/** A record's photos as a page shows them. */
export const photoViews = (recordId: string, photos: StoredPhoto[]) =>
  photos.map((p) => ({ id: p.id, url: sealedPhotoUrl(recordId, p.id) }))
