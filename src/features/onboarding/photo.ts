/** Recorta la foto a un cuadrado de 360 px y la devuelve como data URL JPEG. */
export async function resizePhoto(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const size = 360;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const s = Math.min(img.width, img.height);
  ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
  return c.toDataURL("image/jpeg", 0.82);
}
