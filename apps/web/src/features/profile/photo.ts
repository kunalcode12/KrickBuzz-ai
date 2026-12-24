import { PHOTO_MAX_BYTES } from '@krikbuzz/shared';

/** What the server keeps: a square of this many pixels. */
const SIZE = 256;

/** Where the photo sits behind the round window. Lengths are in widths of that window. */
export interface Crop {
  x: number;
  y: number;
  /** 1 when the shorter side of the photo just fills the window. */
  zoom: number;
}

export const CENTRED: Crop = { x: 0, y: 0, zoom: 1 };
export const MOST_ZOOM = 4;

/** How big the photo is next to the window. */
export function scaled({ width, height }: { width: number; height: number }, zoom: number) {
  const shorter = Math.min(width, height);
  return { width: (width / shorter) * zoom, height: (height / shorter) * zoom };
}

/** Keeps the window filled: the photo may not be pulled away from its edges. */
export function keepInside(crop: Crop, photo: { width: number; height: number }): Crop {
  const zoom = Math.min(MOST_ZOOM, Math.max(1, crop.zoom));
  const { width, height } = scaled(photo, zoom);
  const within = (value: number, size: number) =>
    Math.max(-(size - 1) / 2, Math.min((size - 1) / 2, value));
  return { zoom, x: within(crop.x, width), y: within(crop.y, height) };
}

export function loadPhoto(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => {
      URL.revokeObjectURL(image.src);
      reject(new Error('This file is not a picture that your browser can open'));
    };
    image.src = URL.createObjectURL(file);
  });
}

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * Cuts the photo down in the browser. The original never leaves the device, and neither does what
 * phones hide inside a picture, such as the place where it was taken.
 */
export async function cutOut(image: HTMLImageElement, crop: Crop): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not prepare the photo');
  const { width, height } = scaled(
    { width: image.naturalWidth, height: image.naturalHeight },
    crop.zoom,
  );
  context.imageSmoothingQuality = 'high';
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, SIZE, SIZE);
  context.drawImage(
    image,
    (0.5 + crop.x - width / 2) * SIZE,
    (0.5 + crop.y - height / 2) * SIZE,
    width * SIZE,
    height * SIZE,
  );

  for (const quality of [0.86, 0.7, 0.5]) {
    // Safari can't write WebP and hands back a PNG instead, which is far bigger than a JPEG.
    const webp = await encode(canvas, 'image/webp', quality);
    const blob = webp?.type === 'image/webp' ? webp : await encode(canvas, 'image/jpeg', quality);
    if (blob && blob.size <= PHOTO_MAX_BYTES) return blob;
  }
  throw new Error('Your browser could not make the photo small enough');
}
