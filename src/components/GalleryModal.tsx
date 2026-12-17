import React, { useState, useRef } from 'react';
import { X, ChevronLeft, ChevronRight, Image as ImageIcon, Plus, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { compressImage } from '../utils/imageCompressor';

interface GalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  plantName: string;
  images: string[];
  isPro?: boolean;
  onAddPhoto?: (imageUrl: string) => Promise<void> | void;
  onUpgradeRequired?: () => void;
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  isOpen,
  onClose,
  plantName,
  images,
  isPro = false,
  onAddPhoto,
  onUpgradeRequired
}) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen || !images || images.length === 0) return null;

  const handleAddPhotoClick = () => {
    if (!isPro && images.length >= 1) {
      onUpgradeRequired?.();
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onAddPhoto) return;
    setIsUploading(true);
    try {
      const reader = new FileReader();
      const base64: string = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const compressed = await compressImage(base64, {
        maxDimension: 900,
        targetMaxSizeBytes: 240 * 1024,
        initialQuality: 0.78
      });
      await onAddPhoto(compressed.base64);
      setActiveIdx(images.length);
    } catch (err) {
      console.error('Failed to add progress photo:', err);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePrev = () => {
    setActiveIdx((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIdx((prev) => (prev === images.length - 1 ? 0 : prev + 1));
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8 bg-[#202B26]/65 backdrop-blur-lg">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] max-w-4xl w-full p-6 shadow-2xl relative flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
            <div className="flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-[var(--primary)]" />
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {plantName} Gallery ({activeIdx + 1}/{images.length})
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {onAddPhoto && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhotoClick}
                    disabled={isUploading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isUploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>{!isPro && images.length >= 1 ? 'Add Photo (Grower)' : 'Add Progress Photo'}</span>
                  </button>
                </>
              )}
              <button 
                onClick={onClose}
                className="p-1.5 text-[#5A6D57] hover:text-[var(--primary)] rounded-lg hover:bg-[var(--primary-soft)]/70 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Main Active Image with Controls */}
          <div className="relative flex-1 min-h-[350px] md:min-h-[450px] my-4 rounded-xl overflow-hidden bg-black/60 border border-[var(--border)] flex items-center justify-center">
            <img 
              src={images[activeIdx]} 
              alt={`${plantName} photo ${activeIdx + 1}`}
              className="max-h-[500px] w-full object-contain rounded-xl"
            />

            {images.length > 1 && (
              <>
                <button
                  onClick={handlePrev}
                  className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-[#202B26]/45 hover:bg-[var(--primary-soft)]/70 text-[var(--text-primary)] border border-[var(--primary)]/25 transition-all hover:scale-105 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  onClick={handleNext}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-[#202B26]/45 hover:bg-[var(--primary-soft)]/70 text-[var(--text-primary)] border border-[var(--primary)]/25 transition-all hover:scale-105 cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {/* Thumbnails row */}
          <div className="flex items-center gap-3 overflow-x-auto py-2 hide-scrollbar">
            {images.map((img, idx) => (
              <button
                key={idx}
                onClick={() => setActiveIdx(idx)}
                className={`w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                  activeIdx === idx 
                    ? 'border-[var(--primary)]/25 ring-2 ring-[var(--primary)]/25 scale-105 shadow-[var(--shadow)]' 
                    : 'border-[var(--border)] opacity-60 hover:opacity-100'
                }`}
              >
                <img src={img} alt="thumb" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
