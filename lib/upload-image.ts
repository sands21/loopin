import { supabase } from "@/lib/supabase/client";

// Phones refuse to redraw very large pictures, and Loopin shows them about 620px wide.
const longestSide = 2560;

/** Redraws the picture, which leaves out hidden details such as where it was taken. */
async function redraw(file: File): Promise<Blob> {
  // shortcut: GIFs go up as they are, or they would stop moving; clean them on a server
  // if anyone finds personal details in one.
  // slice() drops the file's own name.
  if (file.type === "image/gif") return file.slice(0, file.size, file.type);

  const picture = await createImageBitmap(file);
  const scale = Math.min(1, longestSide / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();

  const keepsType = ["image/png", "image/webp"].includes(file.type);
  const copy = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, keepsType ? file.type : "image/jpeg", 0.9),
  );
  if (!copy) throw new Error("The picture could not be redrawn.");
  return copy;
}

/**
 * Uploads a picture and returns its public address. The address, name, and file say nothing
 * about who added it, because the post it goes on may be anonymous.
 */
export async function uploadImage(file: File) {
  let copy: Blob;
  try {
    copy = await redraw(file);
  } catch {
    throw new Error("That picture could not be opened. Try a JPG, PNG, WebP, or GIF.");
  }

  const bucket = supabase.storage.from("uploads");
  const path = `images/${crypto.randomUUID()}.${copy.type.split("/")[1]}`;
  const { error } = await bucket.upload(path, copy);
  if (error) {
    console.error("Unable to upload the picture", error);
    throw new Error("That picture did not upload. Try it again.");
  }
  return bucket.getPublicUrl(path).data.publicUrl;
}
