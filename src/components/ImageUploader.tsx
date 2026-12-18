import React, { useRef, useState, useEffect } from 'react';
import { Camera, Upload, X, CheckCircle2, Circle, Zap, Sparkles, Image as ImageIcon, Lock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { compressImage, CompressionResult } from '../utils/imageCompressor';

interface ImageUploaderProps {
  onImageSelected: (base64: string) => void;
  isLoading: boolean;
  title?: string;
  subtitle?: string;
  loadingText?: string;
  loadingSubtext?: string;
  isAuthenticated?: boolean;
  onUnauthorized?: () => void;
}

export const ImageUploader: React.FC<ImageUploaderProps> = ({ 
  onImageSelected, 
  isLoading,
  title = "Identify a Plant",
  subtitle = "Take a photo or drag & drop an image",
  loadingText = "Analyzing your plant...",
  loadingSubtext = "Our AI expert is identifying the species",
  isAuthenticated = true,
  onUnauthorized
}) => {
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionStats, setCompressionStats] = useState<CompressionResult | null>(null);
  const [compressError, setCompressError] = useState<string | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isLoading) {
      setProgress(0);
      interval = setInterval(() => {
        setProgress(p => {
          if (p < 30) return p + 1.5; // Compressing & Uploading
          if (p < 60) return p + 0.8; // AI Vision Scan
          if (p < 85) return p + 0.4; // Database cross-reference
          if (p < 98) return p + 0.1; // Generating insights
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
      setCompressError('Please upload a valid image file (JPG, PNG, WebP).');
      return;
    }

    setCompressError(null);
    setIsCompressing(true);

    try {
      // 1. Compress & downsample to max 1600px, target ~800KB
      const result = await compressImage(file, {
        maxDimension: 1600,
        targetMaxSizeBytes: 800 * 1024,
        initialQuality: 0.85,
        minQuality: 0.65
      });

      setCompressionStats(result);
      setPreview(result.base64);
      onImageSelected(result.base64);
    } catch (err) {
      console.warn('Image compression fallback:', err);
      // Graceful fallback to FileReader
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

  const handleTriggerUpload = (type: 'file' | 'camera') => {
    if (!isAuthenticated) {
      onUnauthorized?.();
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
    handleFileChange(e);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement> | React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (!isAuthenticated) {
      onUnauthorized?.();
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      return;
    }
    
    let file: File | undefined;
    
    if ('dataTransfer' in e) {
      file = e.dataTransfer.files?.[0];
    } else {
      file = e.target.files?.[0];
    }

    if (file) {
      processFile(file);
    }
  };

  const clearPreview = () => {
    setPreview(null);
    setCompressionStats(null);
    setCompressError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const steps = [
    { threshold: 0, text: compressionStats ? `Optimized (${compressionStats.formattedCompressedSize})` : "Optimizing photo (~1600px)" },
    { threshold: 30, text: "Scanning leaf surface & color" },
    { threshold: 60, text: "Checking for common plant issues" },
    { threshold: 85, text: "Preparing your care report" }
  ];

  return (
    <div className="w-full max-w-2xl mx-auto p-2 md:p-4">
      <AnimatePresence mode="wait">
        {!preview ? (
          <motion.div
            key="upload-prompt"
            initial={{ opacity: 0, y: 10 }}
            animate={{ 
              opacity: 1, 
              y: 0,
              scale: isDragging ? 1.01 : 1,
              borderColor: isDragging ? 'var(--primary)' : 'var(--border)'
            }}
            exit={{ opacity: 0, scale: 0.97 }}
            onDragOver={(e: any) => { e.preventDefault(); setIsDragging(true); }}
            onDragLeave={(e: any) => { e.preventDefault(); setIsDragging(false); }}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-[var(--radius-card)] p-8 md:p-12 flex flex-col items-center justify-center gap-4 transition-all duration-300 group ${isDragging ? 'bg-[var(--primary-soft)]/40' : 'bg-[var(--surface)] hover:bg-[var(--surface-muted)]'}`}
          >
            <motion.div 
              animate={{ y: isDragging ? -6 : 0 }}
              className="bg-[var(--primary-soft)] border border-[var(--border)] p-5 rounded-[var(--radius-component)] group-hover:scale-105 transition-transform duration-300 relative cursor-pointer"
              onClick={() => handleTriggerUpload('file')}
            >
              <Camera className="w-8 h-8 text-[var(--primary)] relative z-10" />
            </motion.div>
            
            <div className="text-center space-y-1">
              <p className="text-lg font-display font-semibold text-[var(--text-primary)]">{title}</p>
              <p className="text-xs md:text-sm font-ui text-[var(--text-secondary)]">{subtitle}</p>
            </div>

            {/* Unauthorized Notice Banner */}
            {!isAuthenticated && (
              <div 
                onClick={() => onUnauthorized?.()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--warning-bg)] border border-[var(--border)] text-[var(--text-primary)] text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity"
              >
                <Lock className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>Sign in required to upload &amp; analyze plants</span>
              </div>
            )}

            {/* Hidden native inputs */}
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

            {/* Dual Action Buttons: Instant Camera & Gallery Upload */}
            <div className="flex flex-col sm:flex-row items-center gap-3 mt-2 w-full max-w-sm">
              <button
                type="button"
                onClick={() => handleTriggerUpload('camera')}
                disabled={isCompressing}
                className="w-full sm:flex-1 py-3 px-4 rounded-[var(--radius-component)] bg-[var(--primary)] hover:opacity-90 text-[var(--surface)] font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Take Photo</span>
              </button>

              <button
                type="button"
                onClick={() => handleTriggerUpload('file')}
                disabled={isCompressing}
                className="w-full sm:flex-1 py-3 px-4 rounded-[var(--radius-component)] bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/50 border border-[var(--border)] text-[var(--text-primary)] font-semibold text-xs flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[var(--primary)]" />
                <span>Upload File</span>
              </button>
            </div>

            {/* Compression Engine & Privacy Note */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] text-[11px] font-ui text-[var(--text-secondary)]">
              <Zap className="w-3 h-3 text-[var(--primary)]" />
              <span>Resized locally &amp; analyzed securely for care guidance (not a guaranteed diagnosis)</span>
            </div>

            {compressError && (
              <p className="text-xs text-rose-600 mt-1 font-medium">{compressError}</p>
            )}

            {isCompressing && (
              <div className="flex items-center gap-2 text-xs text-[var(--primary)] font-medium animate-pulse">
                <Camera className="w-3.5 h-3.5" />
                <span>Optimizing photo...</span>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="preview"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative rounded-[var(--radius-card)] overflow-hidden aspect-square md:aspect-video bg-[var(--surface-muted)] border border-[var(--border)]"
          >
            <img 
              src={preview} 
              alt="Plant preview" 
              className={`w-full h-full object-cover transition-all duration-700 ${isLoading ? 'scale-105 brightness-50' : 'scale-100'}`}
              referrerPolicy="no-referrer"
            />
            
            {!isLoading && <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent pointer-events-none" />}
            
            {/* Compression Stats Badge */}
            {compressionStats && !isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute bottom-4 left-4 right-4 sm:right-auto bg-[var(--surface)]/95 backdrop-blur-md border border-[var(--border)] rounded-[var(--radius-component)] px-3.5 py-2 flex items-center gap-2 text-xs z-20"
              >
                <Zap className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-[var(--primary)] font-semibold">Optimized:</span>
                  <span className="text-[var(--text-secondary)]">
                    {compressionStats.formattedOriginalSize} → <strong className="text-[var(--text-primary)]">{compressionStats.formattedCompressedSize}</strong>
                  </span>
                  {compressionStats.compressionRatio > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-[var(--primary-soft)] text-[var(--primary)] font-semibold text-[10px]">
                      -{compressionStats.compressionRatio}% in {compressionStats.durationMs}ms
                    </span>
                  )}
                </div>
              </motion.div>
            )}

            <button
              type="button"
              onClick={clearPreview}
              disabled={isLoading}
              className="absolute top-4 right-4 bg-[var(--surface)]/90 hover:bg-rose-50 backdrop-blur-md p-2.5 rounded-full text-[var(--text-secondary)] hover:text-rose-700 border border-[var(--border)] hover:border-rose-200 transition-colors disabled:opacity-0 z-50 cursor-pointer"
              aria-label="Remove photo and upload new"
            >
              <X className="w-5 h-5" />
            </button>

            {isLoading && (
              <>
                {/* Scan line overlay */}
                <motion.div 
                  className="absolute left-0 right-0 h-[2px] bg-[var(--primary-soft)] z-10"
                  animate={{ top: ['0%', '100%', '0%'] }}
                  transition={{ duration: 3, ease: 'linear', repeat: Infinity }}
                >
                   <div className="absolute inset-0 bg-[var(--primary-soft)]/30 blur-sm h-10 -top-5" />
                </motion.div>
                
                {/* Targeting reticles */}
                <div className="absolute inset-8 border border-white/25 rounded-xl pointer-events-none z-0">
                  <div className="absolute top-0 left-0 w-10 h-10 border-t-2 border-l-2 border-[var(--primary-soft)] rounded-tl-xl" />
                  <div className="absolute top-0 right-0 w-10 h-10 border-t-2 border-r-2 border-[var(--primary-soft)] rounded-tr-xl" />
                  <div className="absolute bottom-0 left-0 w-10 h-10 border-b-2 border-l-2 border-[var(--primary-soft)] rounded-bl-xl" />
                  <div className="absolute bottom-0 right-0 w-10 h-10 border-b-2 border-r-2 border-[var(--primary-soft)] rounded-br-xl" />
                </div>

                <div className="absolute inset-0 flex flex-col items-center justify-center z-20 p-4">
                  <div className="bg-[var(--surface)]/95 backdrop-blur-xl p-6 rounded-[var(--radius-card)] border border-[var(--border)] text-[var(--text-primary)] min-w-[280px] max-w-sm w-full">
                    <div className="flex items-center justify-between mb-4 border-b border-[var(--border)] pb-3">
                      <span className="text-[var(--primary)] font-mono text-2xl font-bold">
                        {Math.round(progress)}%
                      </span>
                      <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-[var(--text-secondary)] font-semibold">
                        Processing
                      </span>
                    </div>

                    <div className="space-y-3">
                      {steps.map((step, idx) => {
                        const isActive = progress >= step.threshold && (idx === steps.length - 1 || progress < steps[idx + 1].threshold);
                        const isComplete = idx < steps.length - 1 && progress >= steps[idx + 1].threshold;
                        
                        return (
                          <div key={idx} className={`flex items-center gap-3 text-xs transition-all duration-300 ${isActive ? 'text-[var(--text-primary)] translate-x-1.5' : isComplete ? 'text-[var(--primary)]' : 'text-[var(--text-secondary)]/60'}`}>
                            {isComplete ? (
                              <CheckCircle2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                            ) : isActive ? (
                              <motion.div
                                animate={{ scale: [1, 1.15, 1] }}
                                transition={{ repeat: Infinity, duration: 1.2 }}
                                className="shrink-0"
                              >
                                <Circle className="w-4 h-4 text-[var(--primary)] fill-[var(--primary-soft)]" />
                              </motion.div>
                            ) : (
                              <Circle className="w-4 h-4 shrink-0" />
                            )}
                            <span className={isActive ? 'font-semibold text-[var(--text-primary)]' : ''}>{step.text}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

