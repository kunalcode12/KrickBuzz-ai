'use client';

import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Loader } from '@/components/ui/loader';
import { Sheet } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { CENTRED, cutOut, keepInside, loadPhoto, MOST_ZOOM, scaled, type Crop } from './photo';

interface CropperProps {
  file: File;
  busy: boolean;
  onDone: (photo: Blob) => void;
  onFail: () => void;
}

/** The photo behind a round window. It can be moved around and made bigger. */
function Cropper({ file, busy, onDone, onFail }: CropperProps) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [crop, setCrop] = useState<Crop>(CENTRED);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => {
    let gone = false;
    let url = '';
    loadPhoto(file).then(
      (loaded) => {
        url = loaded.src;
        if (gone) URL.revokeObjectURL(url);
        else setImage(loaded);
      },
      () => {
        if (gone) return;
        toast('That file is not a picture your browser can open. Try a JPEG or PNG.', 'bad');
        onFail();
      },
    );
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, onFail]);

  if (!image) {
    return (
      <div className="grid h-72 place-items-center">
        <Loader label="Opening the photo" className="text-2xl" />
      </div>
    );
  }

  const photo = { width: image.naturalWidth, height: image.naturalHeight };
  const change = (next: Partial<Crop>) => setCrop((now) => keepInside({ ...now, ...next }, photo));
  const size = scaled(photo, crop.zoom);

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const known = fingers.current;
    const before = known.get(event.pointerId);
    if (!before) return;
    const now = { x: event.clientX, y: event.clientY };
    const window = event.currentTarget.clientWidth;
    const other = [...known].find(([id]) => id !== event.pointerId)?.[1];
    // Two fingers make it bigger or smaller. Each of them does half of the moving.
    const by = other
      ? Math.hypot(now.x - other.x, now.y - other.y) /
        Math.max(1, Math.hypot(before.x - other.x, before.y - other.y))
      : 1;
    const share = other ? 0.5 : 1;
    setCrop((c) =>
      keepInside(
        {
          zoom: c.zoom * by,
          x: c.x + ((now.x - before.x) / window) * share,
          y: c.y + ((now.y - before.y) / window) * share,
        },
        photo,
      ),
    );
    known.set(event.pointerId, now);
  };
  const letGo = (event: PointerEvent) => fingers.current.delete(event.pointerId);

  return (
    <>
      <div
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        }}
        onPointerMove={onPointerMove}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        className="relative mx-auto size-72 max-w-full cursor-grab touch-none overflow-hidden rounded-3xl bg-ink active:cursor-grabbing"
      >
        <img
          src={image.src}
          alt="Your photo"
          draggable={false}
          className="pointer-events-none absolute top-1/2 left-1/2 max-w-none -translate-1/2 select-none"
          style={{
            width: `${size.width * 100}%`,
            height: `${size.height * 100}%`,
            marginLeft: `${crop.x * 100}%`,
            marginTop: `${crop.y * 100}%`,
          }}
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-full border-3 border-white shadow-[0_0_0_10rem_rgb(17_17_18/0.6)]"
        />
      </div>
      <div className="flex items-center gap-3">
        <Minus className="size-5 shrink-0 text-muted" aria-hidden />
        <input
          type="range"
          min={1}
          max={MOST_ZOOM}
          step={0.01}
          value={crop.zoom}
          aria-label="Size of the photo"
          onChange={(event) => change({ zoom: Number(event.target.value) })}
          className="h-11 min-w-0 flex-1 rounded-full accent-coral"
        />
        <Plus className="size-5 shrink-0 text-muted" aria-hidden />
      </div>
      <Button
        className="min-h-12"
        busy={busy}
        onClick={() => {
          cutOut(image, crop).then(onDone, (error: Error) => toast(error.message, 'bad'));
        }}
      >
        Use this photo
      </Button>
    </>
  );
}

interface PhotoSheetProps {
  file: File | null;
  busy: boolean;
  onClose: () => void;
  onDone: (photo: Blob) => void;
}

export function PhotoSheet({ file, busy, onClose, onDone }: PhotoSheetProps) {
  return (
    <Sheet open={file !== null} onClose={onClose} title="Move it into place">
      {file && <Cropper file={file} busy={busy} onDone={onDone} onFail={onClose} />}
    </Sheet>
  );
}
