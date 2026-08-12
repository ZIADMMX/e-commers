'use client';

import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:3001';

type SocketRoom = 'reception' | 'admin' | 'pos' | 'global';

export function useSocket<T = any>(
  room: SocketRoom,
  eventName: string,
  onEvent?: (data: T) => void
) {
  const [isConnected, setIsConnected] = useState(false);
  const [lastData, setLastData] = useState<T | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    // Initialize Socket Client
    const socket = io(SOCKET_URL, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setIsConnected(true);
      // Join assigned room
      socket.emit('join_room', room);
    });

    socket.on('disconnect', () => {
      setIsConnected(false);
    });

    if (eventName) {
      socket.on(eventName, (data: T) => {
        setLastData(data);
        if (onEvent) {
          onEvent(data);
        }
      });
    }

    return () => {
      if (eventName) {
        socket.off(eventName);
      }
      socket.disconnect();
    };
  }, [room, eventName]);

  return {
    isConnected,
    lastData,
    socket: socketRef.current,
  };
}
