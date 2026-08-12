'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from '@/lib/i18n/context';

interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
}

interface CartItem {
  product: Product;
  quantity: number;
}

export default function POSPage() {
  const { t, locale } = useTranslation();
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD' | 'WALLET'>('CASH');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      const res = await fetch('/api/products');
      if (res.ok) {
        const data = await res.json();
        setProducts(data.products || []);
      }
    } catch (err) {
      console.error('Fetch products error:', err);
    }
  };

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart(
      (prev) =>
        prev
          .map((item) => {
            if (item.product.id === productId) {
              const newQty = item.quantity + delta;
              return newQty > 0 ? { ...item, quantity: newQty } : null;
            }
            return item;
          })
          .filter(Boolean) as CartItem[]
    );
  };

  const totalAmount = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    try {
      setLoading(true);
      const res = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
          paymentMethod,
        }),
      });

      if (res.ok) {
        alert(locale === 'ar' ? '🎉 تمت عملية البيع بنجاح!' : '🎉 Sale checkout completed!');
        setCart([]);
      } else {
        const errData = await res.json();
        alert(`❌ ${errData.error || t('common.error')}`);
      }
    } catch (err) {
      console.error('Checkout error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 max-w-7xl mx-auto">
      {/* Product Catalog Grid */}
      <div className="lg:col-span-2 space-y-6">
        <div className="glass-card p-6 border-l-4 border-l-yellow-400">
          <h1 className="text-2xl font-black text-white flex items-center gap-2 uppercase">
            <span>🛒</span> {t('pos.title')}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">{t('pos.products')}</p>
        </div>

        {/* Product Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {products.length > 0 ? (
            products.map((p) => (
              <button
                key={p.id}
                onClick={() => addToCart(p)}
                className="glass-card glass-card-hover p-4 text-start flex flex-col justify-between h-36 border-t-2 border-t-yellow-400 cursor-pointer"
              >
                <div>
                  <h3 className="font-black text-sm text-white line-clamp-2">{p.name}</h3>
                  <span className="text-[11px] text-zinc-400 font-bold block mt-1">
                    {locale === 'ar' ? 'المخزون:' : 'Stock:'} {p.stock}
                  </span>
                </div>
                <div className="flex justify-between items-center mt-2 pt-2 border-t border-zinc-800">
                  <span className="font-black text-yellow-400 text-sm">{p.price} ج.م</span>
                  <span className="w-7 h-7 rounded-lg bg-yellow-400 text-zinc-950 flex items-center justify-center font-black text-xs">
                    +
                  </span>
                </div>
              </button>
            ))
          ) : (
            <div className="col-span-full py-12 text-center text-zinc-500 font-bold glass-card">
              {t('common.noData')}
            </div>
          )}
        </div>
      </div>

      {/* Cart & Checkout Panel */}
      <div className="glass-card p-6 flex flex-col justify-between space-y-6 border-t-4 border-t-yellow-400">
        <div>
          <h2 className="text-lg font-black text-white border-b border-zinc-800 pb-3 flex items-center gap-2">
            <span>🛍️</span> {t('pos.cart')}
          </h2>

          <div className="mt-4 space-y-3 max-h-80 overflow-y-auto">
            {cart.length > 0 ? (
              cart.map((item) => (
                <div
                  key={item.product.id}
                  className="flex justify-between items-center p-3 rounded-xl bg-zinc-900 border border-zinc-800"
                >
                  <div>
                    <h4 className="font-bold text-xs text-white">{item.product.name}</h4>
                    <span className="text-[11px] text-yellow-400 font-black">
                      {item.product.price * item.quantity} ج.م
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => updateQuantity(item.product.id, -1)}
                      className="w-6 h-6 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-black text-xs cursor-pointer"
                    >
                      -
                    </button>
                    <span className="text-xs font-black text-white">{item.quantity}</span>
                    <button
                      onClick={() => updateQuantity(item.product.id, 1)}
                      className="w-6 h-6 rounded bg-yellow-400 text-zinc-950 font-black text-xs cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-center py-8 text-xs text-zinc-500 font-bold">
                {t('pos.emptyCart')}
              </p>
            )}
          </div>
        </div>

        {/* Total & Checkout Controls */}
        <div className="space-y-4 pt-4 border-t border-zinc-800">
          <div className="flex justify-between items-center text-sm">
            <span className="text-zinc-400 font-bold">{t('pos.total')}</span>
            <span className="text-2xl font-black text-yellow-400">{totalAmount} ج.م</span>
          </div>

          {/* Payment Method Selector */}
          <div>
            <label className="block text-xs font-bold text-zinc-400 mb-2">
              {t('pos.paymentMethod')}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['CASH', 'CARD', 'WALLET'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setPaymentMethod(m)}
                  className={`py-2 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    paymentMethod === m
                      ? 'bg-yellow-400 text-zinc-950 shadow-[0_0_15px_rgba(250,204,21,0.4)]'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                  }`}
                >
                  {m === 'CASH' ? t('pos.cash') : m === 'CARD' ? t('pos.card') : t('pos.wallet')}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={handleCheckout}
            disabled={cart.length === 0 || loading}
            className="w-full py-3.5 btn-power-yellow text-zinc-950 font-black text-sm rounded-xl shadow-lg cursor-pointer disabled:opacity-50"
          >
            {loading ? t('common.loading') : `⚡ ${t('pos.completeSale')}`}
          </button>
        </div>
      </div>
    </div>
  );
}
