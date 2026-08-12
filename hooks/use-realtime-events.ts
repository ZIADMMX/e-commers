'use client';

import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';

export interface GateEvent {
  type: 'GATE_CHECK_IN' | 'GATE_DENIED';
  memberId?: string;
  memberName?: string;
  timestamp: string;
  message?: string;
}

export function useRealtimeEvents() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [lastEvent, setLastEvent] = useState<GateEvent | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);

  useEffect(() => {
    // Connect to WebSockets / Socket.io server
    const socketInstance = io(process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:3001', {
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });

    socketInstance.on('connect', () => {
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
    });

    socketInstance.on('gate-access', (data: GateEvent) => {
      setLastEvent(data);
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, []);

  return {
    socket,
    isConnected,
    lastEvent,
  };
}
