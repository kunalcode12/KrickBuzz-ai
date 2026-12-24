'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconButton } from './button';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/**
 * Slides up from the bottom on a phone and opens in the middle on a bigger screen. It is a real
 * <dialog>, so the browser takes care of the Escape key and keeps the focus inside.
 */
export function Sheet({ open, onClose, title, children }: SheetProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current!;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-lenis-prevent
      onClose={onClose}
      onClick={(event) => {
        // The dialog's own box is covered by its content, so a click on it means the backdrop.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="sheet"
    >
      <div className="grid gap-4 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <header className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-2xl">
            {title}
          </h2>
          <IconButton label="Close" tone="sunken" onClick={() => dialog.current?.close()}>
            <X className="size-5" />
          </IconButton>
        </header>
        {open && children}
      </div>
    </dialog>
  );
}
