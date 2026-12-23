import { hash, verify } from '@node-rs/argon2';
import { createGate } from '../lib/async';

// OWASP's recommended minimum for argon2id.
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

// Hashing is heavy on purpose. Two at a time keeps a burst of sign-ups from starving the live feed.
const gate = createGate(2);

export const hashPassword = (password: string) => gate(() => hash(password, OPTIONS));

let decoy: Promise<string> | undefined;

/**
 * Checks a password. When the account does not exist it still does the same work against a decoy,
 * so response time does not reveal which emails are registered.
 */
export async function checkPassword(password: string, stored: string | null): Promise<boolean> {
  if (stored === null) {
    decoy ??= hashPassword('not a real password');
    const target = await decoy;
    await gate(() => verify(target, password));
    return false;
  }
  return gate(() => verify(stored, password));
}
