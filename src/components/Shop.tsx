import React, { useState, useEffect } from 'react';
import { ShoppingBag, Star, Check, Sparkles, Filter, ShieldCheck, Tag, PackageOpen } from 'lucide-react';
import { ShopItem } from '../types/botanical';
import { EmptyState } from './EmptyState';
import { loadUserAppState, saveUserAppState } from '../services/userStateDb';

export const Shop: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [cartItems, setCartItems] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('folicue_shop_cart');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [successToast, setSuccessToast] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadUserAppState<string[]>('shopCart', 'folicue_shop_cart').then((savedCart) => {
      if (!cancelled && Array.isArray(savedCart)) {
        setCartItems(savedCart);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const items: ShopItem[] = [
    {
      id: 'item-1',
      name: 'Organic Liquid Rose & Bloom Booster',
      category: 'Fertilizers',
      price: 18.99,
      rating: 4.9,
      reviewsCount: 342,
      imageUrl: 'https://images.unsplash.com/photo-1617576683096-00fc8eecb3af?auto=format&fit=crop&w=600&q=80',
      description: 'Bio-active microbial extract formulated for hybrid tea roses and tropical ornamentals.',
      inStock: true
    },
    {
      id: 'item-2',
      name: 'Smart 3-in-1 Soil Moisture & pH Sensor',
      category: 'Smart Sensors',
      price: 29.50,
      rating: 4.8,
      reviewsCount: 819,
      imageUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=600&q=80',
      description: 'Precision electrode probe for testing deep root hydro-saturation and light levels instantly.',
      inStock: true
    },
    {
      id: 'item-3',
      name: 'Ergonomic Titanium Botanical Pruner',
      category: 'Tools',
      price: 24.99,
      rating: 4.9,
      reviewsCount: 512,
      imageUrl: 'https://images.unsplash.com/photo-1617576683096-00fc8eecb3af?auto=format&fit=crop&w=600&q=80',
      description: 'Ultra-sharp Japanese bypass blades for clean stem incisions that prevent bacterial ingress.',
      inStock: true
    },
    {
      id: 'item-4',
      name: 'Handcrafted Unglazed Terracotta Planter',
      category: 'Pots & Soil',
      price: 22.00,
      rating: 4.7,
      reviewsCount: 198,
      imageUrl: 'https://images.unsplash.com/photo-1485955900006-10f4d324d411?auto=format&fit=crop&w=600&q=80',
      description: 'Porous clay pot with matching drainage saucer for superior root aeration and moisture balance.',
      inStock: true
    },
    {
      id: 'item-5',
      name: 'Premium Chunky Aroid Potting Medium',
      category: 'Pots & Soil',
      price: 16.50,
      rating: 4.9,
      reviewsCount: 420,
      imageUrl: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=600&q=80',
      description: 'Custom blend of pine bark, pumice, coco coir chunks, and activated horticultural charcoal.',
      inStock: true
    },
    {
      id: 'item-6',
      name: 'Ultra-Fine Continuous Botanical Mister',
      category: 'Tools',
      price: 14.99,
      rating: 4.8,
      reviewsCount: 650,
      imageUrl: 'https://images.unsplash.com/photo-1512496015851-a90fb38ba796?auto=format&fit=crop&w=600&q=80',
      description: 'Aerosol-free continuous 360° spray mechanism for gentle foliage hydration.',
      inStock: true
    }
  ];

  const categories = ['All', 'Fertilizers', 'Smart Sensors', 'Tools', 'Pots & Soil'];

  const filteredItems = selectedCategory === 'All' 
    ? items 
    : items.filter(i => i.category === selectedCategory);

  const handleAddToCart = (item: ShopItem) => {
    const next = [...cartItems, item.id];
    setCartItems(next);
    void saveUserAppState('shopCart', next, 'folicue_shop_cart');
    setSuccessToast(`Added "${item.name}" to cart!`);
    setTimeout(() => setSuccessToast(null), 3000);
  };

  return (
    <div className="w-full max-w-6xl mx-auto p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--primary)] text-xs font-bold uppercase tracking-wider mb-2">
            <ShoppingBag className="w-3.5 h-3.5" />
            Curated Botanical Store
          </div>
          <h2 className="text-2xl md:text-4xl font-bold text-[var(--text-primary)] font-sans">
            Folicue Botanical Apothecary
          </h2>
          <p className="text-xs md:text-sm text-[#5A6D57]">
            Professional organic fertilizers, calibrated moisture meters, and precision tools.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div className="px-4 py-2 bg-[var(--surface)] border border-[var(--border)] rounded-xl text-xs text-[#425449] flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[var(--primary)]" />
            <span className="font-bold text-[var(--text-primary)]">{cartItems.length}</span>
            <span>Items in Cart</span>
          </div>
        </div>
      </div>

      {/* Categories Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              selectedCategory === cat
                ? 'bg-[var(--primary)] text-[var(--surface)] shadow-md font-bold'
                : 'bg-[var(--surface)] text-[#425449] hover:text-[var(--primary)] border border-[var(--border)] hover:border-[var(--primary)]/50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Items Grid */}
      {filteredItems.length === 0 ? (
        <EmptyState
          variant="card"
          icon={PackageOpen}
          badge="Botanical Supply Store"
          title="No Products Found"
          description={`No botanical supplies match the "${selectedCategory}" category filter. Switch categories or check back soon for incoming stock.`}
          action={{
            label: "Show All Supplies",
            onClick: () => setSelectedCategory('All')
          }}
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredItems.map((item) => {
            const isAdded = cartItems.includes(item.id);
            return (
              <div 
                key={item.id}
                className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] overflow-hidden shadow-lg flex flex-col justify-between hover:border-[var(--primary)]/50 transition-all group"
              >
                <div className="h-48 w-full bg-black/40 overflow-hidden relative">
                  <img 
                    src={item.imageUrl} 
                    alt={item.name} 
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-black/60 backdrop-blur-md text-[10px] font-bold text-[var(--primary)] border border-white/10 uppercase tracking-wider">
                    {item.category}
                  </span>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <div className="flex items-center gap-1 text-amber-700 text-xs">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                        <span className="font-bold">{item.rating}</span>
                        <span className="text-[var(--text-secondary)] text-[10px]">({item.reviewsCount})</span>
                      </div>
                      <span className="text-base font-extrabold text-[var(--primary)]">${item.price}</span>
                    </div>

                    <h3 className="text-sm font-bold text-[var(--text-primary)] group-hover:text-[#1E3310] transition-colors">
                      {item.name}
                    </h3>
                    <p className="text-xs text-[#5A6D57] mt-1 leading-relaxed line-clamp-2">
                      {item.description}
                    </p>
                  </div>

                  <button
                    onClick={() => handleAddToCart(item)}
                    className={`w-full py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      isAdded
                        ? 'bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--primary)]/25'
                        : 'bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] shadow-[var(--shadow)]'
                    }`}
                  >
                    {isAdded ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
                    <span>{isAdded ? 'Added to Cart' : 'Add to Cart'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Success Toast */}
      {successToast && (
        <div className="fixed bottom-6 right-6 z-50 p-4 bg-[var(--surface)] border border-[var(--primary)]/25 rounded-xl shadow-2xl text-[var(--primary)] text-xs font-bold flex items-center gap-2 animate-bounce">
          <Check className="w-4 h-4 text-[var(--primary)]" />
          <span>{successToast}</span>
        </div>
      )}
    </div>
  );
};
