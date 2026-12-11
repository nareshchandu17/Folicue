import React, { useState, useRef } from 'react';
import { Image as ImageIcon, Send, Loader2, X, AlertTriangle } from 'lucide-react';
import { checkContentSafety } from '../../utils/moderation';
import { uploadCommunityImage, deleteCommunityMedia } from '../../services/communityMedia';

interface CommentComposerProps {
  isAuthenticated: boolean;
  onOpenAuthModal?: () => void;
  onSubmit: (content: string, photoUrl?: string | null, photoStoragePath?: string | null) => Promise<void>;
}

export const CommentComposer: React.FC<CommentComposerProps> = ({
  isAuthenticated,
  onOpenAuthModal,
  onSubmit,
}) => {
  const [text, setText] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isAuthenticated) {
    return (
      <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]">
        <span className="text-xs text-[#425449]">Sign in to reply to this discussion.</span>
        <button
          type="button"
          onClick={onOpenAuthModal}
          className="px-4 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--surface)] text-xs font-semibold"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleTextChange = (val: string) => {
    setText(val);
    const safety = checkContentSafety(val);
    setWarning(safety.isSafe ? null : safety.warningMessage || 'Restricted terminology detected.');
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setIsUploading(true);
    try {
      if (photoPath) await deleteCommunityMedia(photoPath);
      const uploaded = await uploadCommunityImage(file, 'comments');
      setPhotoUrl(uploaded.url);
      setPhotoPath(uploaded.storagePath);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload image.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || isUploading || isSubmitting) return;
    const safety = checkContentSafety(text);
    if (!safety.isSafe) {
      setError(safety.warningMessage || 'Content violates community guidelines.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSubmit(text.trim(), photoUrl, photoPath);
      setText('');
      setPhotoUrl(null);
      setPhotoPath(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setError(err?.message || 'Failed to submit response.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      {photoUrl && (
        <div className="flex items-center gap-2 p-2 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] w-fit">
          <img src={photoUrl} alt="Response attachment preview" className="w-12 h-12 rounded object-cover" />
          <button
            type="button"
            aria-label="Remove comment photo"
            onClick={() => {
              if (photoPath) void deleteCommunityMedia(photoPath);
              setPhotoUrl(null);
              setPhotoPath(null);
            }}
            className="p-1 rounded-full bg-rose-100 text-rose-700 hover:bg-rose-200"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {warning && (
        <div role="status" className="p-2 rounded-lg bg-[var(--warning-bg)] border border-amber-300 text-amber-900 text-xs flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{warning}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={handleFile}
          aria-label="Attach response photo"
          className="hidden"
        />
        <button
          type="button"
          disabled={isUploading}
          onClick={() => fileInputRef.current?.click()}
          aria-label="Attach photo"
          className="p-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-[#425449] hover:text-[var(--primary)] hover:border-[var(--primary)]/40 disabled:opacity-50"
        >
          {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={text}
          onChange={(e) => handleTextChange(e.target.value)}
          aria-label="Write a response"
          placeholder="Write a helpful response..."
          className="flex-1 bg-[var(--surface-muted)] border border-[var(--border)] rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[#5A6D57] focus:outline-none focus:border-[var(--primary)] focus:bg-[var(--surface)]"
        />

        <button
          type="submit"
          disabled={isSubmitting || isUploading || !text.trim() || !!warning}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] text-xs font-semibold disabled:opacity-50"
        >
          {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span className="hidden sm:inline">Reply</span>
        </button>
      </div>
    </form>
  );
};
