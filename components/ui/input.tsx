'use client';

import React, { InputHTMLAttributes, forwardRef, useState } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  icon?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, icon, type = 'text', className = '', ...props }, ref) => {
    const [showPassword, setShowPassword] = useState(false);
    const isPasswordType = type === 'password';

    const actualType = isPasswordType ? (showPassword ? 'text' : 'password') : type;

    return (
      <div className="space-y-1.5 w-full text-start">
        {label && <label className="block text-xs font-bold text-zinc-300">{label}</label>}
        <div className="relative">
          {icon && (
            <span className="absolute start-3.5 top-3 text-zinc-500 text-xs pointer-events-none">
              {icon}
            </span>
          )}
          <input
            ref={ref}
            type={actualType}
            className={`w-full bg-zinc-900 text-white text-xs font-bold rounded-xl py-3 border border-zinc-800 focus:outline-none focus:border-yellow-400/80 transition-all ${
              icon ? 'ps-10' : 'px-4'
            } ${isPasswordType ? 'pe-10' : 'pe-4'} ${error ? 'border-rose-500' : ''} ${className}`}
            {...props}
          />
          {isPasswordType && (
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute end-3 top-2.5 text-zinc-400 hover:text-yellow-400 text-xs p-1 cursor-pointer transition-colors"
              title={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
            >
              {showPassword ? '🙈' : '👁️'}
            </button>
          )}
        </div>
        {error && <p className="text-[11px] font-bold text-rose-400">{error}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
