import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { getAccessToken } from '../lib/api';
import type { AppNotification } from '../lib/types';

interface SocketContextValue {
  connected: boolean;
}

const SocketContext = createContext<SocketContextValue>({ connected: false });

export function SocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const userKey = user?.id ?? null;

  useEffect(() => {
    if (!userKey) return;
    const token = getAccessToken();
    if (!token) return;

    const socket = io({ auth: { token }, transports: ['websocket', 'polling'] });

    socket.on('notification:new', (notification: AppNotification) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['bookings'] });
      toast.info(notification.title);
    });

    socket.on('admin:refresh', () => {
      queryClient.invalidateQueries({ queryKey: ['admin'] });
    });

    return () => {
      socket.disconnect();
    };
  }, [userKey, queryClient, toast]);

  const value = useMemo(() => ({ connected: Boolean(user) }), [user]);

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSocket() {
  return useContext(SocketContext);
}
