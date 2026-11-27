// Browser-only: re-encodes any photo the browser can decode as JPEG (max side 1600 px, quality 0.85).
export const PHOTO_MAX_SIDE = 1600;
export const PHOTO_QUALITY = 0.85;

export function fitWithin(w: number, h: number, max = PHOTO_MAX_SIDE) {
  const scale = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

export class UnreadablePhotoError extends Error {}

export async function compressPhotoToJpeg(file: File): Promise<File> {
  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    try {
      bitmap = await new Promise<HTMLImageElement>((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
        img.src = url;
      });
    } catch {
      throw new UnreadablePhotoError(
        "Não consegui ler esta foto (formato HEIC do iPhone?). Tire um print da foto ou mude a câmera para \"Mais compatível\" e envie de novo.",
      );
    }
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new UnreadablePhotoError("Seu navegador não conseguiu processar a foto.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  if ("close" in bitmap) bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", PHOTO_QUALITY));
  if (!blob) throw new UnreadablePhotoError("Não consegui converter a foto. Tente outra imagem.");
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return new File([blob], name, { type: "image/jpeg" });
}
