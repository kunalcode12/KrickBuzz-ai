import { create } from 'zustand';
import { toast } from '@/components/ui/toast';
import { api, errorText } from '@/lib/api';

type AlertsStatus = 'off' | 'on' | 'busy';

/** Wicket alerts on this device. */
export const useAlerts = create<{ status: AlertsStatus }>()(() => ({ status: 'off' }));

const isSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const isIphone = () =>
  /iPhone|iPad/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches;

/** The browser wants the server's public key as raw bytes. */
function decodeKey(key: string): Uint8Array<ArrayBuffer> {
  const base64 = key.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (letter) => letter.codePointAt(0)!);
}

const findSubscription = async () => {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
};

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * The first subscription in a new browser goes through the browser maker's push service, and it
 * sometimes never answers. A second try then does, so nobody is left with a button that hangs.
 */
async function subscribe(
  { pushManager }: ServiceWorkerRegistration,
  publicKey: string,
): Promise<PushSubscription> {
  const attempt = () =>
    pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(publicKey) });
  const first = attempt();
  const answer = await Promise.race([first, pause(6_000)]);
  if (answer) return answer;
  const giveUp = pause(20_000).then(() => Promise.reject(new Error('The push service is silent')));
  return Promise.race([first, attempt(), giveUp]);
}

const register = (subscription: PushSubscription) => {
  const { endpoint, keys } = subscription.toJSON();
  return api('/api/push/subscribe', { method: 'POST', body: { endpoint, keys } });
};

/**
 * Checks on every visit whether alerts are on. Registering again tells the server this fan is
 * still around, because it stops alerting people who have been away for a while.
 */
export async function restoreAlerts(): Promise<void> {
  if (!isSupported() || Notification.permission !== 'granted') return;
  const subscription = await findSubscription();
  if (!subscription) return;
  useAlerts.setState({ status: 'on' });
  await register(subscription).catch(() => {});
}

async function turnOn(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    toast('Alerts need the service worker, which only runs in a production build.');
    return;
  }
  if (!isSupported()) {
    toast(
      isIphone() && !isInstalled()
        ? 'On an iPhone, add Krikbuzz to your Home Screen first, then turn on alerts there.'
        : 'This browser cannot show wicket alerts.',
    );
    return;
  }
  if ((await Notification.requestPermission()) !== 'granted') {
    toast('Alerts are blocked. Allow notifications for this site in your browser settings.', 'bad');
    return;
  }

  const [{ publicKey }, registration, old] = await Promise.all([
    api<{ publicKey: string | null }>('/api/push/key'),
    navigator.serviceWorker.ready,
    findSubscription(),
  ]);
  if (!publicKey) {
    toast('Wicket alerts are not set up on this server yet.', 'bad');
    return;
  }
  // An old subscription may belong to an older key, and the browser refuses to have two.
  await old?.unsubscribe();
  await register(await subscribe(registration, publicKey));
  useAlerts.setState({ status: 'on' });
  toast('Wicket alerts are on.', 'good');
}

async function turnOff(): Promise<void> {
  const subscription = await findSubscription();
  if (subscription) {
    const { endpoint } = subscription;
    await subscription.unsubscribe();
    await api('/api/push/unsubscribe', { method: 'POST', body: { endpoint } }).catch(() => {});
  }
  useAlerts.setState({ status: 'off' });
  toast('Wicket alerts are off.');
}

export async function toggleAlerts(): Promise<void> {
  const { status } = useAlerts.getState();
  if (status === 'busy') return;
  useAlerts.setState({ status: 'busy' });
  try {
    await (status === 'on' ? turnOff() : turnOn());
  } catch (error) {
    toast(errorText(error), 'bad');
  }
  if (useAlerts.getState().status === 'busy') useAlerts.setState({ status });
}
