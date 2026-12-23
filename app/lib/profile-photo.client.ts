const SIZE = 512;

/**
 * Center-crops an image to a square and re-encodes it as a 512px WebP. Workers
 * can't process images, and doing it here also keeps the upload small.
 */
export async function squareWebp(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }

  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  canvas
    .getContext("2d")!
    .drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE,
    );
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.9),
  );
  if (!blob) throw new Error("Couldn't process that image.");
  return blob;
}

export async function uploadProfilePhoto(
  blob: Blob,
  version: number,
): Promise<void> {
  const response = await fetch(`/api/profile/photo/${version}`, {
    method: "PUT",
    headers: { "content-type": "image/webp" },
    body: blob,
  });
  if (!response.ok) {
    const { error } = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(error ?? "Photo upload failed");
  }
}
