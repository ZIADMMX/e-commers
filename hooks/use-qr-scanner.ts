'use client';

import { useState, useEffect, useCallback } from 'react';

export function useQrScanner(onScan?: (code: string) => void) {
  const [scannedCode, setScannedCode] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);

  // Keyboard barcode scanner hardware listener (buffers keystrokes ended by Enter key)
  useEffect(() => {
    let buffer = '';
    let timeoutId: NodeJS.Timeout;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore key events if focused on input or textarea elements
      const targetTag = (e.target as HTMLElement)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;

      if (e.key === 'Enter') {
        if (buffer.length > 2) {
          const code = buffer.trim();
          setScannedCode(code);
          if (onScan) onScan(code);
        }
        buffer = '';
      } else if (e.key.length === 1) {
        buffer += e.key;
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => {
          buffer = '';
        }, 200);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      clearTimeout(timeoutId);
    };
  }, [onScan]);

  const startScan = useCallback(() => {
    setIsScanning(true);
  }, []);

  const stopScan = useCallback(() => {
    setIsScanning(false);
  }, []);

  return {
    scannedCode,
    isScanning,
    startScan,
    stopScan,
  };
}
