import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  MessageSquare, 
  Search, 
  Award, 
  Droplets,
  Sun,
  Wind,
  ShieldAlert,
  Sparkles,
  Loader2,
  X,
  ThumbsUp,
  ThumbsDown,
  Users,
  AlertCircle,
  Pencil,
  Trash2
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useCommunityTips } from '../hooks/useCommunityTips';
import { parseFirestoreError } from '../services/firebase';
import { AuthModal } from './AuthModal';
import { EmptyState } from './EmptyState';

const CATEGORIES = ['All', 'Watering', 'Light', 'Soil', 'Pests', 'General'];

const CategoryIcon = ({ category, className }: { category: string; className?: string }) => {
  switch (category) {
    case 'Watering': return <Droplets className={className} />;
    case 'Light': return <Sun className={className} />;
    case 'Soil': return <Wind className={className} />;
    case 'Pests': return <ShieldAlert className={className} />;
    default: return <Sparkles className={className} />;
  }
};

export function CommunityTips() {
  const [activeCategory, setActiveCategory] = useState('All');
  const [curatedOnly, setCuratedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTipId, setEditingTipId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup' | 'verify-email'>('verify-email');
  const { user, isModerator } = useAuth();
  
  const {
    tips,
    isLoading,
    isLoadingMore,
    isSubmitting,
    hasMore,
    loadMoreTips,
    voteError,
    setVoteError,
    handleAddTip,
    handleUpdateTip,
    handleDeleteTip,
    handleCurateTip,
    handleVote
  } = useCommunityTips(activeCategory, { curatedOnly, searchQuery });

  // Form State
  const [newTip, setNewTip] = useState({
    title: '',
    tip: '',
    plantCategory: 'Watering'
  });
  const [errors, setErrors] = useState<{ title?: string; tip?: string }>({});
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const validate = () => {
    const newErrors: { title?: string; tip?: string } = {};
    if (newTip.title.trim().length < 5) newErrors.title = 'Title must be at least 5 characters.';
    if (newTip.title.trim().length > 100) newErrors.title = 'Title must be under 100 characters.';
    if (newTip.tip.trim().length < 20) newErrors.tip = 'Please provide more detail (at least 20 characters).';
    if (newTip.tip.trim().length > 800) newErrors.tip = 'Tip must be under 800 characters.';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmissionError(null);
    setSuccessMessage(null);
    
    if (!validate() || isSubmitting) return;

    try {
      if (editingTipId) {
        await handleUpdateTip(editingTipId, newTip);
        setSuccessMessage('Protocol updated successfully.');
      } else {
        await handleAddTip(newTip);
        setSuccessMessage('Protocol uploaded successfully to the collective database.');
      }
      setNewTip({ title: '', tip: '', plantCategory: 'Watering' });
      setEditingTipId(null);
      setErrors({});
      setTimeout(() => {
        setIsModalOpen(false);
        setSuccessMessage(null);
      }, 1500);
    } catch (err: any) {
      const parsed = parseFirestoreError(err);
      setSubmissionError(err?.message || parsed.userMessage);
    }
  };

  const filteredTips = tips;

  return (
    <div className="max-w-6xl mx-auto px-4 pb-12">
      {/* Search & Filter Header */}
      <div className="flex flex-col md:flex-row gap-4 md:gap-6 items-stretch md:items-end mb-8 md:mb-12">
        <div className="flex-1 space-y-2">
          <label className="text-[10px] font-black uppercase tracking-widest text-[#5A6D57] ml-1">Search Protocols</label>
          <div className="relative group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--primary)] group-focus-within:text-[var(--primary)] transition-colors" />
            <input 
              type="text" 
              placeholder="Query the collective knowledge..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-card)] py-3 md:py-4 pl-12 pr-4 text-[var(--text-primary)] focus:outline-none focus:border-[var(--primary)] transition-all font-ui shadow-inner text-sm md:text-base placeholder:text-emerald-500/40"
            />
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex overflow-x-auto gap-2 pb-2 md:pb-0 no-scrollbar">
            {CATEGORIES.map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 md:px-6 py-2 md:py-3 rounded-xl border text-[11px] md:text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                  activeCategory === cat 
                  ? 'bg-[var(--primary)] text-[var(--surface)] border-[var(--primary)]/25 shadow-[var(--shadow)]' 
                  : 'bg-[var(--surface-muted)] border-[var(--border)] text-[#425449] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]'
                }`}
              >
                {cat !== 'All' && <CategoryIcon category={cat} className="w-3.5 h-3.5 md:w-4 md:h-4" />}
                {cat}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCuratedOnly((prev) => !prev)}
              className={`px-4 md:px-5 py-2 md:py-3 rounded-xl border text-[11px] md:text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                curatedOnly
                  ? 'bg-amber-500/20 text-amber-800 border-amber-400'
                  : 'bg-[var(--surface-muted)] border-[var(--border)] text-[#425449] hover:border-amber-400/60'
              }`}
            >
              <Award className="w-4 h-4" />
              Curated Only
            </button>
          </div>

          <button 
            onClick={() => {
              if (!user) {
                setAuthModalMode('login');
                setAuthModalOpen(true);
                return;
              }
              if (!user.emailVerified) {
                setAuthModalMode('verify-email');
                setAuthModalOpen(true);
                return;
              }
              setIsModalOpen(true);
            }}
            className="bg-[var(--primary)] hover:bg-[#213712] text-[var(--surface)] px-6 md:px-8 py-3 md:py-4 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-[var(--shadow)] hover:shadow-[var(--shadow)] text-xs md:text-sm cursor-pointer"
          >
            <Plus className="w-4 h-4 md:w-5 md:h-5" /> Share Tip
          </button>
        </div>
      </div>

      {/* Vote / Action Error Toast */}
      <AnimatePresence>
        {voteError && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mb-6 p-4 rounded-2xl bg-[var(--warning-bg)] border border-amber-300/80 text-amber-700 text-xs flex items-center justify-between gap-3 shadow-lg"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{voteError}</span>
            </div>
            <div className="flex items-center gap-2">
              {(!user || !user.emailVerified) && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalMode(user ? 'verify-email' : 'login');
                    setAuthModalOpen(true);
                    setVoteError(null);
                  }}
                  className="px-3 py-1 rounded-lg bg-amber-500 text-[var(--text-primary)] font-bold text-xs hover:bg-amber-400 transition-colors"
                >
                  {user ? 'Verify Email' : 'Sign In'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setVoteError(null)}
                className="p-1 text-amber-700 hover:text-[var(--primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-32 space-y-4">
          <Loader2 className="w-12 h-12 text-[var(--primary)] animate-spin" />
          <p className="font-mono text-xs uppercase tracking-widest text-[#5A6D57]">Syncing with collective database...</p>
        </div>
      ) : filteredTips.length === 0 ? (
        <EmptyState
          variant="card"
          icon={MessageSquare}
          badge="Wisdom Exchange"
          title={searchQuery ? "No results found for your query" : "No shared protocols in this category"}
          description={
            searchQuery
              ? `No plant care tips matched "${searchQuery}". Try adjusting your search keywords or category filters.`
              : "No community tips have been shared in this category yet. Be the first to contribute your verified gardening wisdom!"
          }
          action={{
            label: "Share Your Wisdom",
            onClick: () => {
              if (!user) {
                setAuthModalMode('login');
                setAuthModalOpen(true);
              } else {
                setIsModalOpen(true);
              }
            },
            icon: Plus
          }}
          secondaryAction={
            searchQuery || activeCategory !== 'All'
              ? {
                  label: "Reset Filters",
                  onClick: () => {
                    setSearchQuery('');
                    setActiveCategory('All');
                  }
                }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <AnimatePresence mode="popLayout">
            {filteredTips.map((tip, i) => (
              <motion.div
                key={tip.id}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ delay: i * 0.05 }}
                className="group relative"
              >
                <div className={`bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 hover:border-[var(--primary)]/30 transition-all h-full flex flex-col shadow-lg ${tip.isCurated ? 'bg-[var(--surface)]' : ''}`}>
                  {tip.isCurated && (
                    <div className="absolute -top-3 left-6 px-3 py-1 bg-[var(--primary)] text-[var(--surface)] rounded-full flex items-center gap-1.5 shadow-[var(--shadow)]">
                      <Award className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-[var(--text-primary)]">Sage Verified</span>
                    </div>
                  )}

                  <div className="flex justify-between items-start mb-4">
                    <div className={`p-2.5 rounded-xl border border-[var(--border)] ${tip.isCurated ? 'bg-[var(--primary-soft)] text-[var(--primary)]' : 'bg-[var(--surface-muted)] text-[var(--primary)]'}`}>
                      <CategoryIcon category={tip.plantCategory || 'General'} className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-mono text-[#5A6D57] uppercase">
                      {new Date(tip.createdAt?.toDate?.() || tip.createdAt).toLocaleDateString()}
                    </span>
                  </div>

                  <h4 className="text-lg font-display font-bold text-[var(--text-primary)] mb-3 leading-tight group-hover:text-[#1E3310] transition-colors">
                    {tip.title}
                  </h4>
                  
                  <p className="text-[#425449] text-sm font-ui leading-relaxed mb-6 flex-1 italic line-clamp-4">
                    "{tip.tip}"
                  </p>

                  <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 group/vote">
                        <button 
                          onClick={() => handleVote(tip.id!, 'up')}
                          aria-label="Upvote tip"
                          className={`p-1.5 rounded-lg transition-all active:scale-110 cursor-pointer ${
                            tip.userVote === 'up'
                              ? 'bg-[var(--primary)] text-[var(--surface)]'
                              : 'hover:bg-[var(--primary-soft)]/65 text-[#5A6D57] hover:text-[#1E3310]'
                          }`}
                        >
                          <ThumbsUp className="w-4 h-4" />
                        </button>
                        <span className="text-[10px] font-black text-[#425449]">{tip.upvotes || 0}</span>
                      </div>
                      
                      <div className="flex items-center gap-1.5 group/vote">
                        <button 
                          onClick={() => handleVote(tip.id!, 'down')}
                          aria-label="Downvote tip"
                          className={`p-1.5 rounded-lg transition-all active:scale-110 cursor-pointer ${
                            tip.userVote === 'down'
                              ? 'bg-rose-600 text-white'
                              : 'hover:bg-rose-50 text-[#5A6D57] hover:text-rose-700'
                          }`}
                        >
                          <ThumbsDown className="w-4 h-4" />
                        </button>
                        <span className="text-[10px] font-black text-[#425449]">{tip.downvotes || 0}</span>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-1.5">
                      {isModerator && (
                        <button
                          type="button"
                          onClick={() => void handleCurateTip(tip.id, !tip.isCurated)}
                          title={tip.isCurated ? 'Uncurate Tip' : 'Curate Tip'}
                          className={`p-1.5 rounded-lg text-xs transition-colors ${
                            tip.isCurated
                              ? 'bg-amber-500/20 text-amber-800'
                              : 'text-[#5A6D57] hover:bg-amber-500/10 hover:text-amber-700'
                          }`}
                        >
                          <Award className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {(user?.uid === tip.userId || isModerator) && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTipId(tip.id);
                              setNewTip({
                                title: tip.title || '',
                                tip: tip.tip,
                                plantCategory: tip.plantCategory || 'General',
                              });
                              setIsModalOpen(true);
                            }}
                            title="Edit Tip"
                            className="p-1.5 rounded-lg text-[#5A6D57] hover:text-[var(--primary)] hover:bg-[var(--primary-soft)]/60"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteTip(tip.id)}
                            title="Delete Tip"
                            className="p-1.5 rounded-lg text-[#5A6D57] hover:text-rose-700 hover:bg-rose-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <div className="w-6 h-6 rounded-lg bg-[var(--surface-muted)] border border-[var(--primary)]/25 flex items-center justify-center text-[10px] font-black text-[var(--primary)]">
                        {tip.userName?.charAt(0)}
                      </div>
                      <span className="text-xs font-bold text-[#5A6D57] uppercase tracking-tighter">{tip.userName}</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center mt-8">
          <button
            type="button"
            onClick={loadMoreTips}
            disabled={isLoadingMore}
            className="px-6 py-2.5 rounded-xl bg-[var(--surface)] hover:bg-[var(--primary-soft)]/60 text-[var(--primary)] border border-[var(--border)] text-xs font-bold transition-all disabled:opacity-50"
          >
            {isLoadingMore ? 'Loading more tips...' : 'Load More Tips'}
          </button>
        </div>
      )}

      {/* Submission Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-[#202B26]/45 backdrop-blur-sm"
            />
            
            <motion.div 
              initial={{ opacity: 0, y: 50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 100, scale: 0.9 }}
              className="relative w-full max-w-xl bg-[var(--surface)] border border-[var(--primary)]/25 rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 md:p-8 border-b border-[var(--border)] flex justify-between items-center">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-[var(--primary-soft)] rounded-2xl flex items-center justify-center border border-[var(--primary)]/25 text-[var(--primary)]">
                    <Users className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-display font-bold text-[var(--text-primary)]">Contribute Protocol</h3>
                    <p className="text-xs text-[#5A6D57] font-ui uppercase tracking-widest font-black">Collective Gardening IQ</p>
                  </div>
                </div>
                <button onClick={() => setIsModalOpen(false)} className="p-3 hover:bg-[var(--primary-soft)]/50 rounded-2xl transition-colors cursor-pointer">
                  <X className="w-6 h-6 text-[#5A6D57] hover:text-[var(--primary)]" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-6">
                <AnimatePresence>
                  {submissionError && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs font-bold flex items-center gap-2"
                    >
                      <ShieldAlert className="w-4 h-4" />
                      {submissionError}
                    </motion.div>
                  )}
                  {successMessage && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="p-4 bg-[var(--primary-soft)] border border-[var(--primary)]/25 rounded-2xl text-[var(--primary)] text-xs font-bold flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      {successMessage}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[#5A6D57] ml-1">Protocol Type</label>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.filter(c => c !== 'All').map(cat => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNewTip(prev => ({ ...prev, plantCategory: cat }))}
                        className={`px-5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          newTip.plantCategory === cat 
                          ? 'bg-[var(--primary)] text-[var(--surface)] border-[var(--primary)]/25 font-bold' 
                          : 'bg-[var(--surface-muted)] border-[var(--border)] text-[#425449] hover:border-[var(--primary)]/50'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[#5A6D57] ml-1">Title</label>
                  <input 
                    type="text" 
                    required
                    placeholder="e.g., The Monstera Propagation Secret"
                    value={newTip.title}
                    onChange={(e) => {
                      setNewTip(prev => ({ ...prev, title: e.target.value }));
                      if (errors.title) setErrors(prev => ({ ...prev, title: undefined }));
                    }}
                    className={`w-full bg-[var(--surface-muted)] border rounded-2xl p-4 text-[var(--text-primary)] focus:outline-none transition-all font-ui ${
                      errors.title ? 'border-rose-500/50 focus:border-rose-500' : 'border-[var(--border)] focus:border-[var(--primary)]'
                    }`}
                  />
                  {errors.title && (
                    <p className="text-[9px] text-rose-700 font-bold uppercase tracking-tighter ml-1">
                      {errors.title}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-[#5A6D57] ml-1">Tip Details</label>
                  <textarea 
                    required
                    rows={4}
                    placeholder="Describe your breakthrough care methods..."
                    value={newTip.tip}
                    onChange={(e) => {
                      setNewTip(prev => ({ ...prev, tip: e.target.value }));
                      if (errors.tip) setErrors(prev => ({ ...prev, tip: undefined }));
                    }}
                    className={`w-full bg-[var(--surface-muted)] border rounded-2xl p-4 text-[var(--text-primary)] focus:outline-none transition-all font-ui resize-none ${
                        errors.tip ? 'border-rose-500/50 focus:border-rose-500' : 'border-[var(--border)] focus:border-[var(--primary)]'
                    }`}
                  />
                  {errors.tip && (
                    <p className="text-[9px] text-rose-700 font-bold uppercase tracking-tighter ml-1">
                      {errors.tip}
                    </p>
                  )}
                  <p className="text-[9px] text-[#5A6D57] text-right font-mono">ENFORCE PRECISION. NO BIAS.</p>
                </div>

                <button 
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-[var(--primary)] text-[var(--surface)] font-bold py-4 rounded-2xl flex items-center justify-center gap-3 hover:bg-[#213712] disabled:opacity-50 transition-all shadow-[var(--shadow)] cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      UPLOADING PROTOCOL...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      SUBMIT TO COLLECTIVE
                    </>
                  )}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Auth Modal for Unverified or Signed Out Users */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authModalMode}
      />
    </div>
  );
}

