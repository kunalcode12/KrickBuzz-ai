import { describe, expect, it } from 'vitest';
import { CENTRED, keepInside, MOST_ZOOM, scaled } from '@/features/profile/photo';

const wide = { width: 4000, height: 3000 };

describe('cutting a photo to a round picture', () => {
  it('fills the window with the shorter side', () => {
    expect(scaled(wide, 1)).toEqual({ width: 4 / 3, height: 1 });
    expect(scaled({ width: 900, height: 1600 }, 2)).toEqual({ width: 2, height: 32 / 9 });
  });

  it('never shows anything beyond the edge of the photo', () => {
    // At this size there is some room to the sides, and none above or below.
    const crop = keepInside({ x: 5, y: -5, zoom: 1 }, wide);
    expect(crop.x).toBeCloseTo(1 / 6);
    expect(crop.y).toBeCloseTo(0);
    expect(keepInside({ x: -9, y: 9, zoom: 3 }, wide)).toEqual({ x: -1.5, y: 1, zoom: 3 });
  });

  it('keeps the zoom within reason', () => {
    expect(keepInside({ ...CENTRED, zoom: 0.2 }, wide).zoom).toBe(1);
    expect(keepInside({ ...CENTRED, zoom: 99 }, wide).zoom).toBe(MOST_ZOOM);
  });
});
