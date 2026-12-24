import type { AnswerCard, AskEvent, SavedMessage } from '@krikbuzz/shared';
import { create } from 'zustand';
import { api, ApiError, errorText, request } from '@/lib/api';
import { LIVE_MATCH } from '@/lib/env';

const PATH = `/api/matches/${LIVE_MATCH}/ask`;

export interface Turn {
  id: string;
  question: string;
  answer: string;
  /** What the server is doing to find the answer, newest last. */
  steps: string[];
  status: 'thinking' | 'writing' | 'done' | 'failed';
  card: AnswerCard | null;
  refused: boolean;
  /** Which model wrote it, or FROM_SCORECARD when it was computed without one. */
  answeredBy: string | null;
  problem: string | null;
  /** The whole answer has been typed out on screen, so it never types itself out twice. */
  revealed: boolean;
}

interface Conversation {
  turns: Turn[];
  /** Earlier questions have arrived, or there are none to wait for. */
  loaded: boolean;
  /** The fan who asked these questions. */
  owner: string | null;
}

export const useConversation = create<Conversation>()(() => ({
  turns: [],
  loaded: false,
  owner: null,
}));

export const isBusy = ({ turns }: Conversation) => {
  const status = turns.at(-1)?.status;
  return status === 'thinking' || status === 'writing';
};

let asked = 0;

const newTurn = (question: string): Turn => ({
  id: `turn-${(asked += 1)}`,
  question,
  answer: '',
  steps: [],
  status: 'thinking',
  card: null,
  refused: false,
  answeredBy: null,
  problem: null,
  revealed: false,
});

const update = (id: string, change: (turn: Turn) => Partial<Turn>) =>
  useConversation.setState(({ turns }) => ({
    turns: turns.map((turn) => (turn.id === id ? { ...turn, ...change(turn) } : turn)),
  }));

export const markRevealed = (id: string) => update(id, () => ({ revealed: true }));

function apply(turn: Turn, event: AskEvent): Partial<Turn> {
  switch (event.type) {
    case 'step':
      return { steps: [...turn.steps, event.label] };
    case 'text':
      return { status: 'writing', answer: turn.answer + event.text };
    case 'restart':
      // Another model has taken over in the middle of a sentence, and it starts from the top.
      return { status: 'thinking', answer: '' };
    case 'done':
      return {
        status: 'done',
        answer: event.answer,
        card: event.card,
        refused: event.refused,
        answeredBy: event.answeredBy,
      };
    case 'error':
      return { status: 'failed', problem: event.message };
  }
}

/** Splits a stream of server-sent events into messages. A chunk may hold half of one. */
async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<AskEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop()!;
    for (const part of parts) {
      if (part.startsWith('data: ')) yield JSON.parse(part.slice(6)) as AskEvent;
    }
  }
}

/** Sends the question and fills in the answer while it is being written. */
export async function ask(question: string): Promise<Turn | null> {
  if (isBusy(useConversation.getState())) return null;
  const turn = newTurn(question.trim());
  useConversation.setState(({ turns }) => ({ turns: [...turns, turn] }));

  try {
    const response = await request(PATH, {
      method: 'POST',
      body: { question: turn.question },
      headers: { Accept: 'text/event-stream' },
    });
    for await (const event of readEvents(response.body!)) update(turn.id, (t) => apply(t, event));
  } catch (error) {
    update(turn.id, () => ({
      status: 'failed',
      problem:
        error instanceof ApiError && error.status === 429
          ? `That's a lot of questions. Try again in ${error.retryAfter || 60} s.`
          : errorText(error),
    }));
  }

  // A stream that just stops, for example in a tunnel, never sends its "done".
  update(turn.id, ({ status }) =>
    status === 'thinking' || status === 'writing'
      ? { status: 'failed', problem: 'The connection was lost before the answer was finished.' }
      : {},
  );
  return useConversation.getState().turns.find((t) => t.id === turn.id) ?? null;
}

/** Asks a failed question once more, in place of the failed one. */
export function askAgain(turn: Turn): void {
  useConversation.setState(({ turns }) => ({ turns: turns.filter((t) => t.id !== turn.id) }));
  void ask(turn.question);
}

/** Brings back the questions this fan asked earlier in the match. */
export async function loadConversation(owner: string): Promise<void> {
  // If they can't be loaded, new questions still work without the old ones.
  const { messages } = await api<{ messages: SavedMessage[] }>(PATH).catch(() => ({
    messages: [],
  }));
  const turns: Turn[] = [];
  for (const { id, role, content } of messages) {
    if (role === 'user') {
      turns.push({
        ...newTurn(content),
        id: `saved-${id}`,
        status: 'done',
        revealed: true,
      });
    } else if (turns.length > 0) {
      turns[turns.length - 1]!.answer = content;
    }
  }
  useConversation.setState((now) =>
    now.owner === owner ? { loaded: true, turns: [...turns, ...now.turns] } : now,
  );
}

export async function clearConversation(): Promise<void> {
  useConversation.setState({ turns: [], loaded: true });
  await api(PATH, { method: 'DELETE' });
}
