'use client';

import React, { ReactNode } from 'react';

interface CardProps {
  children: ReactNode;
  className?: string;
  hoverable?: boolean;
}

export function Card({ children, className = '', hoverable = false }: CardProps) {
  return (
    <div
      className={`glass-card p-6 border-t-2 border-t-yellow-400 ${
        hoverable ? 'glass-card-hover' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
