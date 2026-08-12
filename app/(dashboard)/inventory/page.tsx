'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from '@/lib/i18n/context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';

interface CategoryObj {
  id?: string;
  name?: string;
}

interface Product {
  id: string;
  name: string;
  price: number;
  stock: number;
  minStock?: number;
  category?: string | CategoryObj;
}

export default function InventoryPage() {
  const { t, locale } = useTranslation();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form State
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('10');
  const [category, setCategory] = useState('المكملات الغذائية');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/products');
      if (res.ok) {
        const data = await res.json();
        setProducts(data.products || []);
      }
    } catch (err) {
      console.error('Fetch products error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          price: parseFloat(price),
          stock: parseInt(stock),
          category,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setName('');
        setPrice('');
        setStock('10');
        fetchProducts();
      } else {
        alert('فشل في إضافة المنتج');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const lowStockCount = products.filter((p) => p.stock <= (p.minStock || 5)).length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 glass-card p-6 border-l-4 border-l-yellow-400">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2 uppercase">
            <span>📦</span> {t('inventory.title')}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {locale === 'ar'
              ? 'إدارة المستودع والمكملات والمشروبات وتنبيهات النقص'
              : 'Manage retail stock, supplements, & low-stock alerts'}
          </p>
        </div>

        <Button onClick={() => setIsModalOpen(true)}>➕ {t('inventory.addProduct')}</Button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <Card>
          <span className="text-xs text-zinc-400 font-bold uppercase">إجمالي المنتجات</span>
          <h2 className="text-3xl font-black text-white mt-1">{products.length} منتج</h2>
        </Card>

        <Card>
          <span className="text-xs text-zinc-400 font-bold uppercase">
            {t('inventory.lowStockAlert')}
          </span>
          <h2 className="text-3xl font-black text-yellow-400 mt-1">{lowStockCount} منتجات</h2>
        </Card>

        <Card>
          <span className="text-xs text-zinc-400 font-bold uppercase">قيمة المخزون الكلية</span>
          <h2 className="text-3xl font-black text-emerald-400 mt-1">
            {products.reduce((acc, p) => acc + p.price * p.stock, 0).toLocaleString()} EGP
          </h2>
        </Card>
      </div>

      {/* Inventory Data Table */}
      <div className="glass-card overflow-hidden border-t-2 border-t-yellow-400">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm text-zinc-300">
            <thead className="bg-zinc-900 text-zinc-400 text-xs uppercase font-extrabold border-b border-zinc-800">
              <tr>
                <th className="py-3.5 px-4">{t('inventory.productName')}</th>
                <th className="py-3.5 px-4">{t('inventory.category')}</th>
                <th className="py-3.5 px-4">{t('subscriptions.price')}</th>
                <th className="py-3.5 px-4">{t('inventory.stock')}</th>
                <th className="py-3.5 px-4">{t('common.status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-zinc-500 font-bold">
                    {t('common.loading')}
                  </td>
                </tr>
              ) : products.length > 0 ? (
                products.map((p) => {
                  const categoryName =
                    typeof p.category === 'object'
                      ? p.category?.name || 'عام'
                      : p.category || 'عام';
                  return (
                    <tr key={p.id} className="hover:bg-zinc-900/60 transition-colors">
                      <td className="py-3.5 px-4 font-black text-white">{p.name}</td>
                      <td className="py-3.5 px-4 text-xs font-bold text-zinc-400">
                        {categoryName}
                      </td>
                      <td className="py-3.5 px-4 font-black text-yellow-400">{p.price} ج.م</td>
                      <td className="py-3.5 px-4 font-black text-white">{p.stock}</td>
                      <td className="py-3.5 px-4">
                        {p.stock <= 5 ? (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500/10 text-rose-400 border border-rose-500/30">
                            ⚠️ مخزون منخفض
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                            متوفر
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-zinc-500 font-bold">
                    {t('common.noData')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Product Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={t('inventory.addProduct')}
      >
        <form onSubmit={handleCreateProduct} className="space-y-4">
          <Input
            label={t('inventory.productName')}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="واي بروتين 2 كجم - شوكولاتة"
            icon="🛍️"
          />
          <Input
            label={t('subscriptions.price')}
            type="number"
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="1200"
            icon="💵"
          />
          <Input
            label={t('inventory.stock')}
            type="number"
            required
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            placeholder="25"
            icon="📦"
          />
          <Input
            label={t('inventory.category')}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="المكملات الغذائية / عصائر ومشروبات"
            icon="🏷️"
          />
          <div className="flex justify-end gap-3 pt-2 border-t border-zinc-800">
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" isLoading={submitting}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
