import type { ChatMessage } from '@krikbuzz/shared';
import { QueryClient } from '@tanstack/react-query';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addChatMessage,
  addNewestPage,
  CHAT_KEY,
  mergeMessages,
  recentFans,
  useUnread,
} from '@/features/chat/chat-data';
import { complete, handleOf, mentions, suggest } from '@/features/chat/mentions';

const message = (id: number): ChatMessage => ({
  id,
  userId: 'someone',
  name: 'Someone',
  text: `Message ${id}`,
  at: '3.2',
  sentAt: '2026-01-01T00:00:00.000Z',
});
const ids = (messages: ChatMessage[] | undefined) => messages?.map((m) => m.id);

beforeEach(() => useUnread.setState({ count: 0, open: false }));

it('keeps messages in order and never shows one twice', () => {
  const older = [message(1), message(2), message(3)];
  const newer = [message(3), message(5), message(4)];
  expect(ids(mergeMessages(newer, older))).toEqual([1, 2, 3, 4, 5]);
});

it('adds a new message to the list, but only once the list has been loaded', () => {
  const queryClient = new QueryClient();
  addChatMessage(queryClient, message(1));
  // Otherwise the chat would open with a single message and never ask for the ones before it.
  expect(queryClient.getQueryData(CHAT_KEY)).toBeUndefined();

  queryClient.setQueryData(CHAT_KEY, [message(1)]);
  addChatMessage(queryClient, message(2));
  expect(ids(queryClient.getQueryData(CHAT_KEY))).toEqual([1, 2]);
});

describe('the newest page from the server', () => {
  const page = (...numbers: number[]) => numbers.map(message);
  const queryClient = new QueryClient();
  const onScreen = (...numbers: number[]) => queryClient.setQueryData(CHAT_KEY, page(...numbers));
  beforeEach(() => {
    queryClient.clear();
    addNewestPage(queryClient, []);
  });

  it('gets a message added that came in while it was on its way', () => {
    addChatMessage(queryClient, message(7));
    addChatMessage(queryClient, message(9));
    expect(ids(addNewestPage(queryClient, page(6, 7, 8)))).toEqual([6, 7, 8, 9]);
  });

  it('keeps older pages that are on screen, and drops what was deleted meanwhile', () => {
    onScreen(1, 2, 3, 4, 5, 6);
    expect(ids(addNewestPage(queryClient, page(3, 4, 6, 7)))).toEqual([1, 2, 3, 4, 6, 7]);
  });

  it('starts afresh when messages are missing in between', () => {
    onScreen(1, 2, 3, 60);
    expect(ids(addNewestPage(queryClient, page(10, 11, 60)))).toEqual([10, 11, 60]);
  });
});

it('counts unread messages while the chat is closed', () => {
  const queryClient = new QueryClient();
  addChatMessage(queryClient, message(1));
  addChatMessage(queryClient, message(2));
  expect(useUnread.getState().count).toBe(2);
  useUnread.setState({ open: true });
  addChatMessage(queryClient, message(3));
  expect(useUnread.getState().count).toBe(0);
});

it('knows who has written lately, with the picture they have now', () => {
  const from = (id: number, userId: string | null, picture?: string): ChatMessage => ({
    ...message(id),
    userId,
    name: `Fan ${userId}`,
    ...(picture && { picture }),
  });
  const messages = [from(1, 'a', 'avatar:lion'), from(2, 'b'), from(3, null), from(4, 'a')];
  expect(recentFans([...messages, from(5, 'me')], 'me')).toEqual([
    { id: 'a', name: 'Fan a' },
    { id: 'b', name: 'Fan b' },
  ]);
});

describe('tagging somebody', () => {
  const names = ['Ravi Kumar', 'Rashida Khan', 'A Sharma', 'Zoë'];
  const fans = names.map((name) => ({ id: name, name }));
  const offered = (text: string) => suggest(text, fans)?.map((s) => s.handle);

  it('uses the first name, unless that is only a letter', () => {
    expect(names.map(handleOf)).toEqual(['Ravi', 'Rashida', 'ASharma', 'Zoë']);
  });

  it('offers the umpire and the fans who fit what has been typed so far', () => {
    expect(offered('is that true @')).toEqual(['ai', 'Ravi', 'Rashida', 'ASharma']);
    expect(offered('@ra')).toEqual(['Ravi', 'Rashida']);
    expect(offered('well said @ZO')).toEqual(['Zoë']);
    expect(offered('@um')).toEqual(['ai']);
    expect(offered('@xyz')).toEqual([]);
  });

  it('leaves e-mail addresses and finished tags alone', () => {
    expect(offered('write to me@ra')).toBeUndefined();
    expect(offered('@ravi look')).toBeUndefined();
    expect(offered('no tag here')).toBeUndefined();
  });

  it('puts the whole tag in place of what was typed', () => {
    const [ravi] = suggest('look @ra', fans)!;
    expect(complete('look @ra', ravi!)).toBe('look @Ravi ');
  });

  it('knows whether somebody is meant, whatever the case', () => {
    expect(mentions('what do you say, @RAVI?', 'Ravi Kumar')).toBe(true);
    expect(mentions('ravi, look', 'Ravi Kumar')).toBe(false);
    expect(mentions('@ravindra look', 'Ravi Kumar')).toBe(false);
  });
});
