'use client';

import React, { ReactNode } from 'react';

interface TableProps {
  headers: string[];
  children: ReactNode;
  emptyText?: string;
  isEmpty?: boolean;
}

export function Table({
  headers,
  children,
  emptyText = 'لا توجد بيانات للعرض',
  isEmpty = false,
}: TableProps) {
  return (
    <div className="glass-card overflow-hidden border-t-2 border-t-yellow-400">
      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm text-zinc-300">
          <thead className="bg-zinc-900 text-zinc-400 text-xs uppercase font-extrabold border-b border-zinc-800">
            <tr>
              {headers.map((h, i) => (
                <th key={i} className="py-3.5 px-4">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/80">
            {isEmpty ? (
              <tr>
                <td colSpan={headers.length} className="py-8 text-center text-zinc-500 font-bold">
                  {emptyText}
                </td>
              </tr>
            ) : (
              children
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
