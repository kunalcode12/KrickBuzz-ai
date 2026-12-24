import { create } from 'zustand';
import { toast } from '@/components/ui/toast';

/** Sent by Chrome, Edge and Samsung Internet when the app can be installed. Not a standard type yet. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

/** Holds the browser's offer to install the app until the fan asks for it. */
export const useInstallOffer = create<{ offer: InstallPromptEvent | null }>()(() => ({
  offer: null,
}));

export function watchInstallOffer(): () => void {
  const onOffer = (event: Event) => {
    event.preventDefault();
    useInstallOffer.setState({ offer: event as InstallPromptEvent });
  };
  const onInstalled = () => {
    useInstallOffer.setState({ offer: null });
    toast('Krikbuzz is installed. It opens without a connection too.', 'good');
  };
  window.addEventListener('beforeinstallprompt', onOffer);
  window.addEventListener('appinstalled', onInstalled);
  return () => {
    window.removeEventListener('beforeinstallprompt', onOffer);
    window.removeEventListener('appinstalled', onInstalled);
  };
}

export async function install(): Promise<void> {
  const { offer } = useInstallOffer.getState();
  // Browsers let a page use the same offer only once.
  useInstallOffer.setState({ offer: null });
  await offer?.prompt();
}
