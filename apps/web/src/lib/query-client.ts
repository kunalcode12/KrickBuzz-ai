import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        // Trying again only helps when the server was unreachable or had a problem of its own.
        retry: (failures, error) =>
          failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
        refetchOnWindowFocus: false,
        // Ask even when offline: the service worker may have a saved copy.
        networkMode: 'always',
      },
      mutations: { networkMode: 'always' },
    },
  });
