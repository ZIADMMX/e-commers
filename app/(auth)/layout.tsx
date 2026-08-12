'use client';

import React from 'react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-zinc-950 text-white flex items-center justify-center p-6 relative overflow-hidden">
      {/* Power Radial Background Glow */}
      <div className="absolute w-[600px] h-[600px] rounded-full bg-yellow-400/10 blur-[130px] pointer-events-none -top-20 -left-20"></div>
      <div className="absolute w-[450px] h-[450px] rounded-full bg-yellow-400/5 blur-[100px] pointer-events-none -bottom-20 -right-20"></div>

      <div className="w-full max-w-md space-y-6 z-10">{children}</div>
    </div>
  );
}
