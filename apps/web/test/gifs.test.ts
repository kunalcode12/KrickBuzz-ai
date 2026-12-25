import { beforeEach, expect, it, vi } from 'vitest';
import { searchGifs } from '@/features/chat/gifs';
import { ApiError } from '@/lib/api';

vi.mock('@/lib/env', () => ({ API_URL: 'http://api.test', KLIPY_KEY: 'the-key' }));

const item = (id: string, about: object) => ({
  id,
  ...about,
  media_formats: { tinygif: { url: `https://static.klipy.com/${id}.gif`, dims: [220, 124] } },
});

const answer = (body: object, status = 200) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(body, { status })),
  );

const asked = (call: number) => {
  const [address] = vi.mocked(fetch).mock.calls[call]!;
  return Object.fromEntries(new URL(address as string).searchParams);
};

beforeEach(() =>
  answer({
    results: [
      item('two', { title: 'Six!', content_description: 'A batter hits a six' }),
      item('one', { title: 'Howzat' }),
      { id: 'without-a-picture' },
    ],
    next: 'page-2',
  }),
);

it('keeps cricket in every search, and the order KLIPY has chosen', async () => {
  expect(await searchGifs('dance', '')).toEqual({
    gifs: [
      {
        id: 'two',
        url: 'https://static.klipy.com/two.gif',
        width: 220,
        height: 124,
        alt: 'A batter hits a six',
      },
      {
        id: 'one',
        url: 'https://static.klipy.com/one.gif',
        width: 220,
        height: 124,
        alt: 'Howzat',
      },
    ],
    next: 'page-2',
  });
  expect(asked(0)).toMatchObject({ key: 'the-key', q: 'cricket dance', contentfilter: 'high' });
  expect(asked(0)).not.toHaveProperty('pos');

  await searchGifs('Cricket six', 'page-2');
  expect(asked(1)).toMatchObject({ q: 'Cricket six', pos: 'page-2' });
  await searchGifs('', '');
  expect(asked(2)).toMatchObject({ q: 'cricket' });
});

it('stops when there is nothing more', async () => {
  answer({ results: [], next: 'page-3' });
  expect(await searchGifs('six', 'page-2')).toEqual({ gifs: [], next: null });
});

it('says so when the library has a problem or cannot be reached', async () => {
  answer({ result: false }, 429);
  await expect(searchGifs('six', '')).rejects.toMatchObject({
    status: 429,
    message: expect.stringContaining('GIF library') as string,
  });
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  await expect(searchGifs('six', '')).rejects.toBeInstanceOf(ApiError);
});
