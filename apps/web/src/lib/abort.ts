/**
 * A signal that goes off after some time, or earlier together with its parent. AbortSignal.any does
 * the same, but iPhones only have that since iOS 17.4.
 */
export function abortAfter(ms: number, parent?: AbortSignal): AbortSignal {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new DOMException('Too slow', 'TimeoutError')),
    ms,
  );
  const follow = () => {
    clearTimeout(timer);
    controller.abort(parent?.reason);
  };
  if (parent?.aborted) follow();
  else parent?.addEventListener('abort', follow, { once: true });
  return controller.signal;
}
