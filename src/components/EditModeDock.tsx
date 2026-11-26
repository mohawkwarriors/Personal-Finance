import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Layers, Sliders, Sparkles, Check } from 'lucide-react';
import clsx from 'clsx';
import { DisplayDensity } from '../layoutConfig';
import { PWAInstallButton } from './PWAInstallButton';
import { BrandIcon } from './BrandIcon';
import { SPRING_SNAPPY, EXIT_FAST } from '../lib/motionConfig';

interface EditModeDockProps {
  isOpen: boolean;
  activeTabLabel: string;
  currentDensity: DisplayDensity;
  onCycleDensity: () => void;
  onApplyDensityAllTabs: () => void;
  accountsCount: number;
  onOpenAccountsModal: () => void;
  onOpenSmartRulesModal: () => void;
  showZakatTab: boolean;
  onToggleZakatTab: (show: boolean) => void;
  onMatchAllIconsToApp: () => void;
  onDone: () => void;
  sidebarCollapsed?: boolean;
}

/**
 * Single floating bottom dock for Layout & Workspace Customization.
 * Replaces the previous dual stacked edit banners (zero vertical layout jump).
 * Intentionally z-40 so all z-50 modals (Accounts, Smart Rules, SimpleFIN) cleanly overlay it.
 */
export const EditModeDock: React.FC<EditModeDockProps> = ({
  isOpen,
  activeTabLabel,
  currentDensity,
  onCycleDensity,
  onApplyDensityAllTabs,
  accountsCount,
  onOpenAccountsModal,
  onOpenSmartRulesModal,
  showZakatTab,
  onToggleZakatTab,
  onMatchAllIconsToApp,
  onDone,
  sidebarCollapsed = false,
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1, transition: SPRING_SNAPPY }}
          exit={{ opacity: 0, y: 12, scale: 0.96, transition: EXIT_FAST }}
          data-no-tab-swipe="true"
          role="region"
          aria-label="Layout customization toolbar"
          className={clsx(
            'fixed bottom-[74px] md:bottom-5 left-3 right-3 z-40 flex justify-center pointer-events-none select-none',
            sidebarCollapsed ? 'md:left-[72px]' : 'md:left-[72px] lg:left-[248px]'
          )}
        >
          <div className="pointer-events-auto w-max max-w-full flex items-center gap-1.5 px-2.5 py-2 rounded-[10px] border border-[var(--pf-border-strong)] bg-[var(--pf-surface)]/95 backdrop-blur-xl shadow-2xl overflow-x-auto no-scrollbar">
            {/* Status Indicator */}
            <div className="hidden sm:flex items-center gap-1.5 px-2 text-xs font-medium text-[var(--pf-ink)] shrink-0">
              <span className="w-2 h-2 rounded-full bg-[var(--pf-accent)]" />
              <span>Editing {activeTabLabel}</span>
            </div>

            <div className="hidden sm:block h-4 w-px bg-[var(--pf-border-strong)] shrink-0" aria-hidden="true" />

            {/* Density Cycle + All Tabs */}
            <div className="inline-flex items-center rounded-[6px] border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] p-0.5 shrink-0">
              <button
                type="button"
                onClick={onCycleDensity}
                className="pf-pressable px-2.5 py-1.5 min-h-[44px] md:min-h-0 md:px-2 md:py-1 rounded-[5px] text-[11px] font-medium text-[var(--pf-ink)] hover:bg-[var(--pf-surface)] transition-colors flex items-center gap-1.5 capitalize cursor-pointer"
                title={`Display Density: ${currentDensity}. Click to cycle Compact / Comfortable / Spacious.`}
              >
                <Layers className="w-3.5 h-3.5 text-[var(--pf-accent-ink)] shrink-0" />
                <span className="inline-block overflow-hidden min-w-[66px] text-left">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={currentDensity}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={EXIT_FAST}
                      className="inline-block"
                    >
                      {currentDensity}
                    </motion.span>
                  </AnimatePresence>
                </span>
              </button>
              <button
                type="button"
                onClick={onApplyDensityAllTabs}
                className="pf-pressable px-2 py-1.5 min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:px-1.5 md:py-1 rounded-[5px] text-[10px] font-medium text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface)] transition-colors flex items-center justify-center cursor-pointer"
                title="Apply current density to all tabs"
              >
                All
              </button>
            </div>

            {/* Accounts Modal */}
            <button
              type="button"
              onClick={onOpenAccountsModal}
              className="pf-pressable px-3 py-1.5 min-h-[44px] md:min-h-0 md:px-2.5 rounded-[6px] text-[11px] font-medium border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink)] transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
              title="Configure account visibility, ownership, custom names, and tab categorization"
            >
              <Sliders className="w-3.5 h-3.5 text-[var(--pf-ink-muted)]" />
              <span>Accounts</span>
              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[var(--pf-surface)] text-[var(--pf-ink-sec)] tabular-nums">
                {accountsCount}
              </span>
            </button>

            {/* Smart Rules Modal */}
            <button
              type="button"
              onClick={onOpenSmartRulesModal}
              className="pf-pressable px-3 py-1.5 min-h-[44px] md:min-h-0 md:px-2.5 rounded-[6px] text-[11px] font-medium border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink)] transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
              title="View and teach custom merchant categorization rules"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--pf-ink-muted)]" />
              <span>Rules</span>
            </button>

            {/* Zakat Toggle */}
            <button
              type="button"
              onClick={() => onToggleZakatTab(!showZakatTab)}
              className={clsx(
                'pf-pressable px-3 py-1.5 min-h-[44px] md:min-h-0 md:px-2.5 rounded-[6px] text-[11px] font-medium border transition-colors flex items-center gap-1 shrink-0 cursor-pointer',
                showZakatTab
                  ? 'bg-[var(--pf-pos-bg)] border-[var(--pf-pos)]/40 text-[var(--pf-pos-ink)]'
                  : 'border-[var(--pf-border)] bg-[var(--pf-surface-alt)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)]'
              )}
              title="Toggle Zakat tab visibility in navigation"
            >
              <span>Zakat:</span>
              <span className="font-semibold">{showZakatTab ? 'On' : 'Off'}</span>
            </button>

            {/* Match All Icons to App Brand Icon */}
            <button
              type="button"
              onClick={onMatchAllIconsToApp}
              className="pf-pressable hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-[11px] font-medium border border-[var(--pf-border)] bg-[var(--pf-surface-alt)] hover:border-[var(--pf-border-strong)] text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] transition-colors shrink-0 cursor-pointer"
              title="Set all card container icons in this tab to match the Application Icon"
            >
              <BrandIcon showContainer={false} className="w-3.5 h-3.5 text-[var(--pf-pos-ink)]" />
              <span>Match Icons</span>
            </button>

            <div className="hidden md:flex shrink-0">
              <PWAInstallButton variant="compact" />
            </div>

            {/* Done Button */}
            <button
              type="button"
              onClick={onDone}
              className="pf-pressable px-3.5 py-1.5 min-h-[44px] md:min-h-0 md:px-3 rounded-[6px] text-[11px] font-semibold bg-[var(--pf-accent)] hover:opacity-90 text-white transition-opacity flex items-center gap-1 shrink-0 cursor-pointer ml-0.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Done</span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
