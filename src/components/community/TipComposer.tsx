import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Upload, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { uploadCommunityImage, deleteCommunityMedia } from '../../services/communityMedia';
import type { CommunityTip } from '../../services/communityTips';

interface TipComposerProps {
  isOpen: boolean;
  editingTip: CommunityTip | null;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    tip: string;
    plantCategory: string;
    photoUrl?: string | null;
    photoStoragePath?: string | null;
  }) => Promise<void>;
}

const TIP_CATEGORIES = ['Watering', 'Light', 'Soil', 'Pests', 'General'];

export const TipComposer: React.FC<TipComposerProps> = ({
  isOpen,
  editingTip,
  onClose,
  onSubmit,
}) => {
  const [title, setTitle] = useState('');
  const [tipText, setTipText] = useState('');
  const [plantCategory, setPlantCategory] = useState('Watering');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoStoragePath, setPhotoStoragePath] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isSubmittingRef = useRef(isSubmitting);
  isSubmittingRef.current = isSubmitting;

  useEffect(() => {
    if (!isOpen) return;
    if (editingTip) {
      setTitle(editingTip.title || '');
      setTipText(editingTip.tip || '');
      setPlantCategory(editingTip.plantCategory || 'General');
      setPhotoUrl(editingTip.photoUrl || null);
      setPhotoStoragePath(editingTip.photoStoragePath || null);
    } else {
      setTitle('');
      setTipText('');
      setPlantCategory('Watering');
      setPhotoUrl(null);
      setPhotoStoragePath(null);
    }
    setError(null);
    setTimeout(() => titleRef.current?.focus(), 50);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmittingRef.current) onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, editingTip]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setIsUploading(true);
    try {
      const uploaded = await uploadCommunityImage(file, 'tips');
      setPhotoUrl(uploaded.url);
      setPhotoStoragePath(uploaded.storagePath);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload image.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isUploading) return;
    setError(null);

    if (title.trim().length < 3) {
      setError('Title must be at least 3 characters.');
      return;
    }
    if (tipText.trim().length < 10) {
      setError('Please write at least 10 characters for your tip.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        tip: tipText.trim(),
        plantCategory,
        photoUrl,
        photoStoragePath,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save tip.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#202B26]/50 backdrop-blur-xs">
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="tip-composer-title"
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          className="w-full max-w-lg bg-[var(--surface)] border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
            <div>
              <h2 id="tip-composer-title" className="text-lg font-bold text-[var(--text-primary)]">
                {editingTip ? 'Edit plant-care tip' : 'Share a plant-care tip'}
              </h2>
              <p className="text-xs text-[#5A6D57]">Help another gardener learn something useful.</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tip composer"
              className="p-2 rounded-lg text-[#5A6D57] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
            {error && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="tip-title-input" className="block text-xs font-semibold text-[#425449]">
                Title *
              </label>
              <input
                ref={titleRef}
                id="tip-title-input"
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Bottom watering for African violets"
                className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[#5A6D57] focus:outline-none focus:border-[var(--primary)] focus:bg-[var(--surface)]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="tip-category-select" className="block text-xs font-semibold text-[#425449]">
                Category
              </label>
              <select
                id="tip-category-select"
                value={plantCategory}
                onChange={(e) => setPlantCategory(e.target.value)}
                className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--primary)] focus:bg-[var(--surface)]"
              >
                {TIP_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="tip-body-input" className="block text-xs font-semibold text-[#425449]">
                Practical advice *
              </label>
              <textarea
                id="tip-body-input"
                required
                rows={4}
                maxLength={1000}
                value={tipText}
                onChange={(e) => setTipText(e.target.value)}
                placeholder="Share clear, actionable steps that worked for your plants..."
                className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl p-3.5 text-sm text-[var(--text-primary)] placeholder:text-[#5A6D57] focus:outline-none focus:border-[var(--primary)] focus:bg-[var(--surface)]"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#425449]">Image (optional)</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFileUpload}
                aria-label="Upload tip image"
                className="hidden"
              />
              {photoUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-muted)]">
                  <img src={photoUrl} alt="Tip preview" className="w-full max-h-48 object-contain" />
                  <button
                    type="button"
                    aria-label="Remove tip image"
                    onClick={() => {
                      if (photoStoragePath && !editingTip) void deleteCommunityMedia(photoStoragePath);
                      setPhotoUrl(null);
                      setPhotoStoragePath(null);
                    }}
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-rose-700"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full p-3.5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)] hover:border-[var(--primary)]/50 text-xs text-[#425449] flex items-center justify-center gap-2"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" />
                      <span>Uploading image...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4 text-[var(--primary)]" />
                      <span>Attach an optional photo</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--border)] flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#425449] hover:bg-[var(--surface-muted)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isUploading}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] text-xs sm:text-sm font-semibold disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>{editingTip ? 'Save Changes' : 'Publish Tip'}</span>
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
