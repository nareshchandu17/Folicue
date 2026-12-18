import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Camera,
  UploadCloud,
  Upload,
  Sparkles,
  Leaf,
  BookOpen,
  Calendar,
  Check,
  X,
  ChevronRight,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { compressImage } from '../utils/imageCompressor';

interface IdentifyPlantViewProps {
  onImageSelected: (base64: string) => void;
  isLoading: boolean;
  isAuthenticated?: boolean;
  onUnauthorized?: () => void;
  onNavigateToTab: (tab: any) => void;
  remainingScans?: number;
  scanLimit?: number;
  isPro?: boolean;
  nextResetDate?: string;
  onOpenUpgradeModal?: () => void;
}

export const IdentifyPlantView: React.FC<IdentifyPlantViewProps> = ({
  onImageSelected,
  isLoading,
  isAuthenticated = true,
  onUnauthorized,
  onNavigateToTab,
  remainingScans = 5,
  scanLimit = 5,
  isPro = false,
  nextResetDate,
  onOpenUpgradeModal,
}) => {
  const [preview, setPreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressError, setCompressError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isLoading) {
      setProgress(0);
      interval = setInterval(() => {
        setProgress((p) => {
          if (p < 30) return p + 2;
          if (p < 60) return p + 1;
          if (p < 85) return p + 0.5;
          if (p < 96) return p + 0.2;
          return p;
        });
      }, 50);
    } else {
      setProgress(100);
    }
    return () => clearInterval(interval);
  }, [isLoading]);

  const processFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setCompressError('Please upload a valid image file (JPG, PNG, or HEIC).');
      return;
    }

    setCompressError(null);
    setIsCompressing(true);

    try {
      const result = await compressImage(file, {
        maxDimension: 1600,
        targetMaxSizeBytes: 800 * 1024,
        initialQuality: 0.85,
        minQuality: 0.65,
      });
      setPreview(result.base64);
      onImageSelected(result.base64);
    } catch (err) {
      console.warn('Compression fallback:', err);
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setPreview(base64);
        onImageSelected(base64);
      };
      reader.readAsDataURL(file);
    } finally {
      setIsCompressing(false);
    }
  };

  const isQuotaExhausted = remainingScans <= 0;

  const handleTriggerUpload = (type: 'file' | 'camera') => {
    if (!isAuthenticated) {
      onUnauthorized?.();
      return;
    }
    if (isQuotaExhausted) {
      if (!isPro) onOpenUpgradeModal?.();
      return;
    }
    if (type === 'camera') {
      cameraInputRef.current?.click();
    } else {
      fileInputRef.current?.click();
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (!isAuthenticated) {
      onUnauthorized?.();
      return;
    }
    if (isQuotaExhausted) {
      if (!isPro) onOpenUpgradeModal?.();
      return;
    }
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleSampleSelect = async (imageUrl: string) => {
    if (!isAuthenticated) {
      onUnauthorized?.();
      return;
    }
    if (isQuotaExhausted) {
      if (!isPro) onOpenUpgradeModal?.();
      return;
    }
    try {
      setIsCompressing(true);
      const res = await fetch(imageUrl);
      const blob = await res.blob();
      const file = new File([blob], 'sample-plant.jpg', { type: 'image/jpeg' });
      await processFile(file);
    } catch (e) {
      console.error('Failed to load sample plant image:', e);
    } finally {
      setIsCompressing(false);
    }
  };

  const commonPlants = [
    {
      name: 'Monstera deliciosa',
      tag: 'Iconic Tropical',
      image:
        'https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=400&q=80',
    },
    {
      name: 'Snake Plant',
      tag: 'Hardy • Low Light',
      image:
        'https://images.unsplash.com/photo-1592150621744-aca64f48394a?auto=format&fit=crop&w=400&q=80',
    },
    {
      name: 'Golden Pothos',
      tag: 'Trailing Vine',
      image:
        'https://images.unsplash.com/photo-1596547609652-9cf5d8d76921?auto=format&fit=crop&w=400&q=80',
    },
    {
      name: 'Peace Lily',
      tag: 'Flowering Indoor',
      image:
        'https://images.unsplash.com/photo-1512428813834-c702c7702b78?auto=format&fit=crop&w=400&q=80',
    },
    {
      name: 'Rubber Tree',
      tag: 'Glossy Foliage',
      image:
        'https://images.unsplash.com/photo-1509423350716-97f9360b4e09?auto=format&fit=crop&w=400&q=80',
    },
    {
      name: 'Spider Plant',
      tag: 'Pet Safe',
      image:
        'https://images.unsplash.com/photo-1572688484438-313a6e50c333?auto=format&fit=crop&w=400&q=80',
    },
    {
      name: 'Fiddle Leaf Fig',
      tag: 'Dramatic Trees',
      image:
        'https://images.unsplash.com/photo-1545241047-6083a3684587?auto=format&fit=crop&w=400&q=80',
    },
    {
      name: 'Jade Plant',
      tag: 'Succulent',
      image:
        'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=400&q=80',
    },
  ];

  const recentIdentifications = [
    {
      name: 'Monstera deliciosa',
      time: 'Identified 2 days ago',
      image:
        'https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=120&q=80',
    },
    {
      name: 'Snake Plant',
      time: 'Identified 5 days ago',
      image:
        'https://images.unsplash.com/photo-1592150621744-aca64f48394a?auto=format&fit=crop&w=120&q=80',
    },
    {
      name: 'Pothos',
      time: 'Identified 1 week ago',
      image:
        'https://images.unsplash.com/photo-1596547609652-9cf5d8d76921?auto=format&fit=crop&w=120&q=80',
    },
  ];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-12">
      {/* Hidden Native Inputs */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
      />
      <input
        type="file"
        ref={cameraInputRef}
        onChange={handleFileChange}
        accept="image/*"
        capture="environment"
        className="hidden"
      />

      {/* ======================================================== */}
      {/* 1. HERO SECTION: Title, Feature Badges, Plant Hero & Upload Box */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Column (Heading + Badges + Plant Image) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Badge */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF5EE] border border-[#D4E8DA] text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1B4332]">
            <span>PLANT IDENTIFICATION</span>
            <Leaf className="w-3.5 h-3.5 text-[#1B4332]" />
          </div>

          {/* Headline */}
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-display text-[#202B26] tracking-tight leading-[1.12]">
            Identify plants. <br />
            <span className="text-[#2C4718]">Understand their needs.</span>
          </h1>

          {/* Subtitle */}
          <p className="text-[#4D5E54] text-sm sm:text-base leading-relaxed max-w-xl">
            Upload a photo of any leaf, flower, or whole plant. Folicue will identify the likely
            species and give you simple care guidance to help it thrive.
          </p>

          {/* 4 Feature Pills Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {[
              { icon: Leaf, label: 'Likely plant identification' },
              { icon: BookOpen, label: 'Easy care instructions' },
              { icon: Calendar, label: 'Add to your garden & reminders' },
              { icon: Sparkles, label: 'Powered by advanced AI' },
            ].map(({ icon: Icon, label }) => (
              <div key={label} className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-sm flex items-center justify-center shrink-0 text-[#1B4332]">
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <span className="text-xs font-medium text-[#24332B] leading-tight">{label}</span>
              </div>
            ))}
          </div>

          {/* Left Plant Hero Photo */}
          <div className="relative pt-2">
            <div className="relative w-full h-80 sm:h-96 rounded-3xl overflow-hidden shadow-[var(--shadow)] border border-[var(--border)] bg-[var(--surface)] group">
              <img
                src="https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=1200&q=85"
                alt="Lush Monstera Plant"
                className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/30 pointer-events-none" />

              {/* Handwritten note & arrow overlay */}
              <div className="absolute top-5 right-5 pointer-events-none select-none text-right flex flex-col items-end">
                <div className="bg-[#1B4332]/80 backdrop-blur-sm px-3.5 py-2 rounded-2xl border border-white/15 shadow-md">
                  <p className="font-display italic text-white text-sm sm:text-base tracking-wide leading-snug">
                    A clearer photo <br />
                    gets better results
                  </p>
                </div>
                <svg
                  className="w-11 h-11 text-white drop-shadow-md mt-1 mr-3 transform rotate-12"
                  viewBox="0 0 50 50"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M 38 10 C 25 15, 15 25, 18 40" />
                  <polyline points="12,34 18,40 24,35" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Upload Card */}
        <div className="lg:col-span-5 flex flex-col justify-start space-y-3">
          {/* Monthly Quota Pill */}
          <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm text-xs">
            <span className="text-[#4D5E54]">
              {isPro ? 'Pro Plan' : 'Free Plan'}:{' '}
              <strong className={isQuotaExhausted ? 'text-amber-700' : 'text-[#1B4332]'}>
                {remainingScans} of {scanLimit}
              </strong>{' '}
              scans left this month
            </span>
            {!isPro && onOpenUpgradeModal && (
              <button
                type="button"
                onClick={onOpenUpgradeModal}
                className="text-[#1B4332] hover:underline font-semibold cursor-pointer"
              >
                25/mo with Pro
              </button>
            )}
          </div>

          {isQuotaExhausted ? (
            <div className="rounded-3xl border-2 border-dashed border-amber-300 bg-[var(--surface)] p-8 sm:p-10 flex flex-col items-center justify-center text-center shadow-[var(--shadow)] space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
                <Lock className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-[#202B26]">
                  Monthly Scan Limit Reached
                </h3>
                <p className="text-xs text-[#4D5E54] leading-relaxed max-w-xs mx-auto">
                  {isPro
                    ? `You've used all 25 Pro scans for this month. Your monthly quota resets on ${
                        nextResetDate || 'the 1st of next month'
                      }.`
                    : `You've used all 5 free scans for this month. Wait until ${
                        nextResetDate || 'next month'
                      } or upgrade to Folicue Pro for 25 scans per month.`}
                </p>
              </div>
              {!isPro && onOpenUpgradeModal && (
                <button
                  type="button"
                  onClick={onOpenUpgradeModal}
                  className="px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:bg-[#1B4332] text-white font-semibold text-xs transition-colors cursor-pointer"
                >
                  Upgrade to Pro (25 scans/month)
                </button>
              )}
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={handleDrop}
              className={`relative rounded-3xl border-2 border-dashed transition-all duration-200 p-8 sm:p-10 flex flex-col items-center justify-center text-center shadow-[var(--shadow)] ${
                isDragging
                  ? 'border-[#1B4332] bg-[#EBF5EE]/70 scale-[1.01]'
                  : 'border-[#CBE0D5] bg-[var(--surface)] hover:border-[#1B4332]/40'
              }`}
            >
              {/* Center Upload Cloud Icon */}
              <div className="w-16 h-16 rounded-2xl bg-[#EBF5EE] border border-[#D4E8DA] flex items-center justify-center text-[#1B4332] mb-5">
                <UploadCloud className="w-8 h-8" strokeWidth={1.6} />
              </div>

              {/* Title & Drag prompt */}
              <h3 className="text-xl sm:text-2xl font-bold text-[#202B26] mb-2">
                Upload a plant photo
              </h3>
              <p className="text-xs sm:text-sm text-[#4D5E54] mb-6">
                Drag and drop an image here, or{' '}
                <button
                  type="button"
                  onClick={() => handleTriggerUpload('file')}
                  className="text-[#1B4332] hover:underline font-semibold cursor-pointer"
                >
                  choose a file
                </button>
              </p>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 w-full max-w-xs mb-5">
                <button
                  type="button"
                  onClick={() => handleTriggerUpload('file')}
                  disabled={isCompressing || isLoading}
                  className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-[var(--primary)] hover:bg-[#1B4332] text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-sm hover:scale-[1.01] active:scale-[0.99] transition-all cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Choose a photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTriggerUpload('camera')}
                  disabled={isCompressing || isLoading}
                  className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-[var(--surface-muted)] hover:bg-[#EBF5EE] border border-[var(--border)] text-[#1B4332] font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Use camera</span>
                </button>
              </div>

              {/* Supported formats footnote */}
              <p className="text-[11px] text-[#5C7065] tracking-wide">
                JPG, PNG, or HEIC • Max 10MB
              </p>

              {/* Auth Notice if not logged in */}
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => onUnauthorized?.()}
                  className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold cursor-pointer hover:bg-amber-100 transition-colors"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Sign in recommended to save to My Garden</span>
                </button>
              )}

              {/* Error Message */}
              {compressError && (
                <p className="text-xs text-rose-700 mt-3 font-medium bg-rose-50 px-3 py-1.5 rounded-lg border border-rose-200">
                  {compressError}
                </p>
              )}

              {/* Live Loading Overlay while scanning */}
              <AnimatePresence>
                {(isCompressing || isLoading) && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 bg-[var(--surface)]/95 backdrop-blur-md rounded-3xl p-6 flex flex-col items-center justify-center z-20 space-y-4"
                  >
                    <div className="relative w-16 h-16">
                      <div className="absolute inset-0 rounded-full border-2 border-[#E8EFEC]" />
                      <div className="absolute inset-0 rounded-full border-2 border-[#1B4332] border-t-transparent animate-spin" />
                      <div className="absolute inset-0 flex items-center justify-center text-[var(--primary)]">
                        <Leaf className="w-6 h-6 animate-pulse" />
                      </div>
                    </div>

                    <div className="text-center space-y-1">
                      <p className="text-sm font-bold text-[var(--text-primary)]">
                        {isCompressing ? 'Preparing Image...' : 'Analyzing Plant Photo...'}
                      </p>
                      <p className="text-xs text-[#5C7065]">
                        Identifying species, health indicators, and care essentials
                      </p>
                    </div>

                    <div className="w-48 bg-[#E8EFEC] rounded-full h-1.5 overflow-hidden">
                      <motion.div
                        className="bg-[var(--primary)] h-full rounded-full"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>

      {/* ======================================================== */}
      {/* 2. TIPS FOR THE BEST RESULTS */}
      {/* ======================================================== */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-base">💡</span>
            <h3
              style={{ color: '#202B26' }}
              className="text-base sm:text-lg font-bold text-[#202B26]"
            >
              Tips for the best results
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToTab('guide')}
            className="text-xs text-[#1B4332] hover:underline font-semibold flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>View full guide</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Tip 1 */}
          <div className="group rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden hover:border-[#CBE0D5] transition-all shadow-[var(--shadow)]">
            <div className="relative h-28 sm:h-36 overflow-hidden">
              <img
                src="https://images.unsplash.com/photo-1518895949257-7621c3c786d7?auto=format&fit=crop&w=400&q=80"
                alt="Clear, well-lit leaf"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[#1B4332] text-white flex items-center justify-center shadow-sm">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
            </div>
            <div className="p-3.5 space-y-0.5">
              <h4 className="text-xs sm:text-sm font-bold text-[#202B26]">
                Clear, well-lit leaf
              </h4>
              <p className="text-[11px] text-[#5C7065]">Shows shape and details</p>
            </div>
          </div>

          {/* Tip 2 */}
          <div className="group rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden hover:border-[#CBE0D5] transition-all shadow-[var(--shadow)]">
            <div className="relative h-28 sm:h-36 overflow-hidden">
              <img
                src="https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=400&q=80"
                alt="Include flowers if possible"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[#1B4332] text-white flex items-center justify-center shadow-sm">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
            </div>
            <div className="p-3.5 space-y-0.5">
              <h4 className="text-xs sm:text-sm font-bold text-[#202B26]">
                Include flowers if possible
              </h4>
              <p className="text-[11px] text-[#5C7065]">Helps with accurate ID</p>
            </div>
          </div>

          {/* Tip 3 */}
          <div className="group rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden hover:border-[#CBE0D5] transition-all shadow-[var(--shadow)]">
            <div className="relative h-28 sm:h-36 overflow-hidden">
              <img
                src="https://images.unsplash.com/photo-1485955900006-10f4d324d411?auto=format&fit=crop&w=400&q=80"
                alt="Whole plant photo"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[#1B4332] text-white flex items-center justify-center shadow-sm">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
              </div>
            </div>
            <div className="p-3.5 space-y-0.5">
              <h4 className="text-xs sm:text-sm font-bold text-[#202B26]">
                Whole plant photo
              </h4>
              <p className="text-[11px] text-[#5C7065]">Gives more context</p>
            </div>
          </div>

          {/* Tip 4 */}
          <div className="group rounded-2xl bg-[var(--surface)] border border-rose-200 overflow-hidden hover:border-rose-300 transition-all shadow-[var(--shadow)]">
            <div className="relative h-28 sm:h-36 overflow-hidden">
              <img
                src="https://images.unsplash.com/photo-1545241047-6083a3684587?auto=format&fit=crop&w=400&q=80"
                alt="Avoid blurry or dark photos"
                className="w-full h-full object-cover blur-[2px] opacity-75 group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-sm">
                <X className="w-3.5 h-3.5 stroke-[3]" />
              </div>
            </div>
            <div className="p-3.5 space-y-0.5">
              <h4 className="text-xs sm:text-sm font-bold text-[#202B26]">
                Avoid blurry or dark photos
              </h4>
              <p className="text-[11px] text-[#5C7065]">Harder to identify</p>
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* 3. RECENTLY IDENTIFIED */}
      {/* ======================================================== */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Leaf className="w-4 h-4 text-[#1B4332]" />
            <h3
              style={{ color: '#202B26' }}
              className="text-base sm:text-lg font-bold text-[#202B26]"
            >
              Recently Identified
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToTab('garden')}
            className="text-xs text-[#1B4332] hover:underline font-semibold flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>View all</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {recentIdentifications.map((item) => (
            <div
              key={item.name}
              onClick={() => onNavigateToTab('home')}
              className="p-3 rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[#CBE0D5] transition-all flex items-center justify-between gap-3 cursor-pointer group shadow-[var(--shadow)]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={item.image}
                  alt={item.name}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      'https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=120&q=80';
                  }}
                  className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[var(--border)]"
                />
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-[#202B26] truncate group-hover:text-[#1B4332] transition-colors">
                    {item.name}
                  </h4>
                  <p className="text-[11px] text-[#5C7065] truncate">{item.time}</p>
                </div>
              </div>
              <div className="w-7 h-7 rounded-lg bg-[var(--surface-muted)] flex items-center justify-center text-[#5C7065] group-hover:text-[#1B4332] shrink-0 transition-colors">
                <ChevronRight className="w-4 h-4" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ======================================================== */}
      {/* 4. COMMON PLANTS YOU CAN TRY */}
      {/* ======================================================== */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span>🌿</span>
            <h3
              style={{ color: '#202B26' }}
              className="text-base sm:text-lg font-bold text-[#202B26]"
            >
              Common Plants You Can Try
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToTab('guide')}
            className="text-xs text-[#1B4332] hover:underline font-semibold flex items-center gap-1 transition-colors cursor-pointer"
          >
            <span>View all plants</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {commonPlants.map((plant) => (
            <motion.div
              key={plant.name}
              whileHover={{ y: -3 }}
              onClick={() => handleSampleSelect(plant.image)}
              title={`Click to analyze ${plant.name}`}
              className="group rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-hidden hover:border-[#CBE0D5] transition-all cursor-pointer shadow-[var(--shadow)] flex flex-col"
            >
              <div className="relative aspect-square w-full overflow-hidden bg-[var(--surface-muted)]">
                <img
                  src={plant.image}
                  alt={plant.name}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      'https://images.unsplash.com/photo-1614594975525-e45190c55d0b?auto=format&fit=crop&w=400&q=80';
                  }}
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                />
              </div>
              <div className="p-2.5 text-center">
                <h5 className="text-[11px] font-bold text-[#202B26] truncate leading-tight group-hover:text-[#1B4332] transition-colors">
                  {plant.name}
                </h5>
                <span className="text-[10px] text-[#5C7065] truncate block mt-0.5">
                  {plant.tag}
                </span>
              </div>
            </motion.div>
          ))}
        </div>

        <p className="text-[11px] text-[var(--text-secondary)] text-center leading-relaxed pt-2">
          <strong>AI Guidance &amp; Photo Processing:</strong> Photos are resized in your browser and sent securely to
          Folicue&rsquo;s server-side AI for identification. Results are informational guidance only and are not
          guaranteed to be 100% accurate.
        </p>
      </div>
    </div>
  );
};
