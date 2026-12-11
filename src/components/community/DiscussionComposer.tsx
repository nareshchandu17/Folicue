import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  HelpCircle,
  Flower2,
  Leaf,
  MessageSquare,
  Tag,
  Upload,
  AlertTriangle,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { checkContentSafety } from '../../utils/moderation';
import { uploadCommunityImage, deleteCommunityMedia } from '../../services/communityMedia';

interface DiscussionComposerProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    title: string;
    content: string;
    category: 'question' | 'showcase' | 'tip' | 'discussion' | 'identification';
    photoUrl?: string | null;
    photoStoragePath?: string | null;
    plantTag?: string | null;
  }) => Promise<string>;
  suggestedPlants?: { name: string; scientificName: string }[];
}

const CATEGORY_OPTIONS: {
  id: 'question' | 'identification' | 'showcase' | 'discussion';
  label: string;
  prompt: string;
  titlePlaceholder: string;
  bodyPlaceholder: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'question',
    label: 'Question',
    prompt: 'What would you like help with?',
    titlePlaceholder: 'e.g. Why are my Fiddle Leaf Fig leaves drooping?',
    bodyPlaceholder:
      'Share watering schedule, light exposure, soil mix, and when symptoms started...',
    icon: HelpCircle,
  },
  {
    id: 'identification',
    label: 'Plant ID',
    prompt: 'Describe the plant or where you found it.',
    titlePlaceholder: 'e.g. Unknown variegated indoor trailing vine',
    bodyPlaceholder:
      'Describe leaf shape, texture, stem color, and whether it is indoors or outdoors...',
    icon: Leaf,
  },
  {
    id: 'showcase',
    label: 'Garden showcase',
    prompt: 'Tell the community about your garden.',
    titlePlaceholder: 'e.g. Sunny south-facing windowsill after 6 months',
    bodyPlaceholder:
      'Share what you are growing, potting mix choices, or lessons learned...',
    icon: Flower2,
  },
  {
    id: 'discussion',
    label: 'General discussion',
    prompt: 'What would you like to discuss?',
    titlePlaceholder: 'e.g. Favorite peat-free potting mixes for tropicals',
    bodyPlaceholder:
      'Start a thoughtful conversation with fellow growers...',
    icon: MessageSquare,
  },
];

export const DiscussionComposer: React.FC<DiscussionComposerProps> = ({
  isOpen,
  onClose,
  onSubmit,
  suggestedPlants = [],
}) => {
  const [category, setCategory] = useState<'question' | 'showcase' | 'discussion' | 'identification'>('question');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [plantTag, setPlantTag] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoStoragePath, setPhotoStoragePath] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [safetyWarning, setSafetyWarning] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const activeOption = CATEGORY_OPTIONS.find((c) => c.id === category) || CATEGORY_OPTIONS[0];

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isSubmittingRef = useRef(isSubmitting);
  isSubmittingRef.current = isSubmitting;

  useEffect(() => {
    if (!isOpen) return;
    setTimeout(() => titleInputRef.current?.focus(), 50);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmittingRef.current) onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTextChange = (newTitle: string, newContent: string) => {
    setTitle(newTitle);
    setContent(newContent);
    const safety = checkContentSafety(newContent, newTitle);
    setSafetyWarning(safety.isSafe ? null : safety.warningMessage || 'Restricted language detected.');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError(null);
    setIsUploading(true);
    setUploadProgress(25);
    try {
      if (photoStoragePath) {
        await deleteCommunityMedia(photoStoragePath);
      }
      setUploadProgress(60);
      const uploaded = await uploadCommunityImage(file, 'posts');
      setUploadProgress(100);
      setPhotoUrl(uploaded.url);
      setPhotoStoragePath(uploaded.storagePath);
    } catch (err: any) {
      setFormError(err?.message || 'Failed to upload image. Your text has been preserved.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemovePhoto = () => {
    if (photoStoragePath) {
      void deleteCommunityMedia(photoStoragePath);
    }
    setPhotoUrl(null);
    setPhotoStoragePath(null);
    setUploadProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || isUploading) return;
    setFormError(null);

    if (title.trim().length < 3) {
      setFormError('Title must be at least 3 characters.');
      return;
    }
    if (content.trim().length < 10) {
      setFormError('Please provide at least 10 characters of detail.');
      return;
    }
    const safety = checkContentSafety(content, title);
    if (!safety.isSafe) {
      setFormError(safety.warningMessage || 'Content violates community guidelines.');
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        title: title.trim(),
        content: content.trim(),
        category,
        photoUrl,
        photoStoragePath,
        plantTag: plantTag.trim() || null,
      });
      setTitle('');
      setContent('');
      setPlantTag('');
      setPhotoUrl(null);
      setPhotoStoragePath(null);
      setUploadProgress(0);
      onClose();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to publish discussion. Your draft is preserved.');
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
          aria-labelledby="discussion-composer-title"
          initial={{ opacity: 0, scale: 0.97, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          className="w-full max-w-2xl bg-[var(--surface)] border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border)]">
            <div>
              <h2 id="discussion-composer-title" className="text-lg font-bold text-[var(--text-primary)]">
                New Discussion
              </h2>
              <p className="text-xs text-[#5A6D57]">{activeOption.prompt}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Close composer"
              className="p-2 rounded-lg text-[#5A6D57] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
            {formError && (
              <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            {safetyWarning && (
              <div role="status" className="p-3 rounded-xl bg-[var(--warning-bg)] border border-amber-300 text-amber-900 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{safetyWarning}</span>
              </div>
            )}

            {/* Category Selector */}
            <fieldset className="space-y-1.5">
              <legend className="text-xs font-semibold text-[#425449]">Category</legend>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {CATEGORY_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const selected = category === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setCategory(opt.id)}
                      className={`p-2.5 rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
                        selected
                          ? 'bg-[var(--primary-soft)] border-[var(--primary)] text-[var(--primary)] font-semibold'
                          : 'bg-[var(--surface-muted)] border-[var(--border)] text-[#425449] hover:border-[var(--primary)]/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs">
                        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{opt.label}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Title */}
            <div className="space-y-1">
              <label htmlFor="discussion-title" className="block text-xs font-semibold text-[#425449]">
                Title *
              </label>
              <input
                ref={titleInputRef}
                id="discussion-title"
                type="text"
                required
                maxLength={200}
                value={title}
                onChange={(e) => handleTextChange(e.target.value, content)}
                placeholder={activeOption.titlePlaceholder}
                className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[#5A6D57] focus:outline-none focus:border-[var(--primary)] focus:bg-[var(--surface)]"
              />
            </div>

            {/* Plant Tag */}
            <div className="space-y-1.5">
              <label htmlFor="discussion-plant-tag" className="flex items-center gap-1.5 text-xs font-semibold text-[#425449]">
                <Tag className="w-3.5 h-3.5 text-[var(--primary)]" aria-hidden="true" />
                <span>Plant or species (optional)</span>
              </label>
              <input
                id="discussion-plant-tag"
                type="text"
                maxLength={100}
                value={plantTag}
                onChange={(e) => setPlantTag(e.target.value)}
                placeholder="e.g. Monstera deliciosa, Ficus lyrata"
                className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3.5 py-2 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[#5A6D57] focus:outline-none focus:border-[var(--primary)] focus:bg-[var(--surface)]"
              />
              {suggestedPlants.length > 0 && !plantTag && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] text-[#5A6D57]">From your garden:</span>
                  {suggestedPlants.slice(0, 4).map((p, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setPlantTag(`${p.name} (${p.scientificName})`)}
                      className="px-2 py-0.5 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[11px] text-[var(--primary)] hover:bg-[var(--primary-soft)]"
                    >
                      + {p.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Content */}
            <div className="space-y-1">
              <label htmlFor="discussion-content" className="block text-xs font-semibold text-[#425449]">
                Details *
              </label>
              <textarea
                id="discussion-content"
                required
                rows={5}
                maxLength={5000}
                value={content}
                onChange={(e) => handleTextChange(title, e.target.value)}
                placeholder={activeOption.bodyPlaceholder}
                className="w-full bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl p-3.5 text-sm text-[var(--text-primary)] placeholder:text-[#5A6D57] focus:outline-none focus:border-[var(--primary)] focus:bg-[var(--surface)] resize-y leading-relaxed"
              />
            </div>

            {/* Photo Upload */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#425449]">Photo attachment (optional)</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFileUpload}
                aria-label="Upload discussion photo"
                className="hidden"
              />

              {photoUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--surface-muted)]">
                  <img src={photoUrl} alt="Attachment Preview" className="w-full max-h-56 object-contain" />
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    aria-label="Remove attached photo"
                    className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-rose-700 transition-colors"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full p-4 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)] hover:border-[var(--primary)]/50 text-xs text-[#425449] flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[var(--primary)]" aria-hidden="true" />
                      <span>Uploading image ({uploadProgress}%)...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
                      <span>Upload a JPG, PNG, WebP, or GIF image (max 5 MB)</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Footer */}
            <div className="pt-3 border-t border-[var(--border)] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#425449] hover:bg-[var(--surface-muted)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isUploading || !!safetyWarning}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] text-xs sm:text-sm font-semibold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Publishing...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Publish Discussion</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
