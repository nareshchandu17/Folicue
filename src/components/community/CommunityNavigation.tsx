import React from 'react';
import { MessageSquare, Lightbulb } from 'lucide-react';

export type CommunitySection = 'discussions' | 'tips';

interface CommunityNavigationProps {
  activeSection: CommunitySection;
  onSelectSection: (section: CommunitySection) => void;
}

export const CommunityNavigation: React.FC<CommunityNavigationProps> = ({
  activeSection,
  onSelectSection,
}) => {
  const handleKeyDown = (e: React.KeyboardEvent, current: CommunitySection) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onSelectSection(current === 'discussions' ? 'tips' : 'discussions');
    }
  };

  return (
    <div
      role="tablist"
      aria-label="Community sections"
      className="inline-flex items-center p-1 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs"
    >
      <button
        type="button"
        role="tab"
        id="tab-discussions"
        aria-selected={activeSection === 'discussions'}
        aria-controls="panel-discussions"
        tabIndex={activeSection === 'discussions' ? 0 : -1}
        onClick={() => onSelectSection('discussions')}
        onKeyDown={(e) => handleKeyDown(e, 'discussions')}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
          activeSection === 'discussions'
            ? 'bg-[var(--primary)] text-[var(--surface)]'
            : 'text-[#425449] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'
        }`}
      >
        <MessageSquare className="w-4 h-4" aria-hidden="true" />
        <span>Discussions</span>
      </button>

      <button
        type="button"
        role="tab"
        id="tab-tips"
        aria-selected={activeSection === 'tips'}
        aria-controls="panel-tips"
        tabIndex={activeSection === 'tips' ? 0 : -1}
        onClick={() => onSelectSection('tips')}
        onKeyDown={(e) => handleKeyDown(e, 'tips')}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] ${
          activeSection === 'tips'
            ? 'bg-[var(--primary)] text-[var(--surface)]'
            : 'text-[#425449] hover:text-[var(--text-primary)] hover:bg-[var(--surface-muted)]'
        }`}
      >
        <Lightbulb className="w-4 h-4" aria-hidden="true" />
        <span>Tips &amp; Guides</span>
      </button>
    </div>
  );
};
