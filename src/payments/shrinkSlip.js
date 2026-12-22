// Shared by every form that takes a payment slip: fees (student portal),
// class registration, workshops and the store. The slip buckets
// (payment-slips, registration-slips) allow files up to 20 MB.

export const SLIP_MAX_BYTES = 20 * 1024 * 1024; // the buckets' limit
// A bigger phone photo is shrunk before upload, so up to this size is fine.
export const SLIP_PICK_MAX_BYTES = 50 * 1024 * 1024;

// Phone photos of slips are often several MB. A photo bigger than 1.5 MB is
// redrawn at most 2000 px on its long side as a JPEG, which keeps the text
// readable and makes it a few hundred KB. PDFs, and photos the browser can't
// open (e.g. HEIC outside Safari), are sent as they are.
export async function shrinkSlip(file) {
  if (!file.type.startsWith("image/") || file.size <= 1.5 * 1024 * 1024) return file;
  try {
    const img = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 2000 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    img.close?.();
    const blob = await new Promise((resolve) => c.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}
