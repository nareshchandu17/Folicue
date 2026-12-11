import React, { useMemo } from 'react';
import { ShieldCheck, Tag, Award, User } from 'lucide-react';
import type { ForumPost } from '../../types/forum';
import type { CommunityTip } from '../../services/communityTips';

interface CommunitySidebarProps {
  posts: ForumPost[];
  tips: CommunityTip[];
  currentUid?: string;
  onOpenGuidelines: () => void;
  onSelectTopic: (topic: string) => void;
  onFilterMyPosts: () => void;
  onSelectTip: (tip: CommunityTip) => void;
}

export const CommunitySidebar: React.FC<CommunitySidebarProps> = ({
  posts,
  tips,
  currentUid,
  onOpenGuidelines,
  onSelectTopic,
  onFilterMyPosts,
  onSelectTip,
}) => {
  const popularTopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of posts) {
      if (p.plantTag && p.plantTag.trim()) {
        const tag = p.plantTag.trim();
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [posts]);

  const curatedTips = useMemo(() => {
    return tips.filter((t) => t.isCurated).slice(0, 3);
  }, [tips]);

  const myLoadedPostsCount = useMemo(() => {
    if (!currentUid) return 0;
    return posts.filter((p) => p.userId === currentUid).length;
  }, [posts, currentUid]);

  const myLoadedTipsCount = useMemo(() => {
    if (!currentUid) return 0;
    return tips.filter((t) => t.userId === currentUid).length;
  }, [tips, currentUid]);

  return (
    <aside aria-label="Community context" className="space-y-4">
      {/* Community Guidelines */}
      <section className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 space-y-2.5 shadow-[var(--shadow)]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Community guidelines</h2>
        </div>
        <p className="text-xs text-[#425449] leading-relaxed">
          Be welcoming, share genuine gardening experiences, and report unsafe or spam content.
        </p>
        <button
          type="button"
          onClick={onOpenGuidelines}
          className="text-xs font-semibold text-[var(--primary)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded"
        >
          Read full guidelines
        </button>
      </section>

      {/* Popular Topics (derived from real posts) */}
      {popularTopics.length > 0 && (
        <section className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 space-y-3 shadow-[var(--shadow)]">
          <div className="flex items-center gap-2">
            <Tag className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Popular topics</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {popularTopics.map(([topic, count]) => (
              <button
                key={topic}
                type="button"
                onClick={() => onSelectTopic(topic)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)] border border-[var(--border)] text-xs text-[#202B26] font-medium transition-colors"
              >
                <span>{topic}</span>
                <span className="text-[10px] text-[#5A6D57]">({count})</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Your Activity (only real loaded counts) */}
      {currentUid && (
        <section className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 space-y-2.5 shadow-[var(--shadow)]">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Your activity</h2>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]">
              <p className="text-base font-bold text-[var(--text-primary)]">{myLoadedPostsCount}</p>
              <p className="text-[11px] text-[#5A6D57]">Discussions</p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)]">
              <p className="text-base font-bold text-[var(--text-primary)]">{myLoadedTipsCount}</p>
              <p className="text-[11px] text-[#5A6D57]">Shared tips</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onFilterMyPosts}
            className="w-full py-2 rounded-xl bg-[var(--surface-muted)] hover:bg-[var(--border)] text-xs font-semibold text-[#202B26] transition-colors"
          >
            View my posts
          </button>
        </section>
      )}

      {/* Featured Curated Tips (only shown when real curated tips exist) */}
      {curatedTips.length > 0 && (
        <section className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 space-y-3 shadow-[var(--shadow)]">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--primary)]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Featured tips</h2>
          </div>
          <ul className="space-y-2.5">
            {curatedTips.map((tip) => (
              <li key={tip.id}>
                <button
                  type="button"
                  onClick={() => onSelectTip(tip)}
                  className="w-full text-left p-2.5 rounded-xl bg-[var(--surface-muted)] hover:bg-[var(--primary-soft)]/50 border border-[var(--border)] transition-colors space-y-1"
                >
                  <p className="text-xs font-semibold text-[var(--text-primary)] line-clamp-1">
                    {tip.title || 'Plant care tip'}
                  </p>
                  <p className="text-[11px] text-[#5A6D57] line-clamp-2">{tip.tip}</p>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
};
