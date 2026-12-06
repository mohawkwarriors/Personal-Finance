import React, { Suspense, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Building, Plus, Edit2, Trash2 } from 'lucide-react';
import { RentalProperty } from '../types/rental';
import { SPRING_SNAPPY, EXIT_FAST } from '../lib/motionConfig';

const RentalPropertyModal = React.lazy(() =>
  import('./modals/RentalPropertyModal').then((m) => ({ default: m.RentalPropertyModal }))
);

interface RentalPropertyToolbarProps {
  properties: RentalProperty[];
  selectedPropertyId: string;
  onSelectProperty: (id: string) => void;
  onAddProperty: (property: RentalProperty) => void;
  onUpdateProperty: (property: RentalProperty) => void;
  onDeleteProperty: (id: string) => void;
  isEditMode?: boolean;
}

export function RentalPropertyToolbar({
  properties,
  selectedPropertyId,
  onSelectProperty,
  onAddProperty,
  onUpdateProperty,
  onDeleteProperty,
  isEditMode = false,
}: RentalPropertyToolbarProps) {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const selectedProperty =
    properties.find((p) => p.id === selectedPropertyId) || properties[0] || null;

  const totalRent =
    selectedProperty?.units.reduce((acc, u) => acc + (Number(u.monthlyRent) || 0), 0) || 0;

  const handleDelete = () => {
    if (!selectedProperty || properties.length <= 1) return;
    if (!confirmingDelete) {
      setConfirmingDelete(true);
      return;
    }
    onDeleteProperty(selectedProperty.id);
    setConfirmingDelete(false);
  };

  return (
    <>
      <div className="mb-5 p-4 rounded-[var(--pf-radius-card)] bg-[var(--pf-surface)] border border-[var(--pf-border)] flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        {/* Left: Property Selector */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-full bg-[var(--pf-surface-alt)] border border-[var(--pf-border)] flex items-center justify-center text-[var(--pf-accent-ink)] shrink-0">
            <Building className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] text-[var(--pf-ink-muted)] uppercase font-semibold tracking-wider whitespace-nowrap">
                Active Rental Property
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-[4px] bg-[var(--pf-pos-bg)] text-[var(--pf-pos-ink)] font-mono font-medium border border-[var(--pf-pos)]/25 whitespace-nowrap shrink-0">
                {properties.length} {properties.length === 1 ? 'Property' : 'Properties'}
              </span>
              {isEditMode && (
                <span className="text-[10px] px-2 py-0.5 rounded-[4px] bg-[var(--pf-accent-bg)] text-[var(--pf-accent-ink)] font-medium border border-[var(--pf-accent)]/30 whitespace-nowrap shrink-0">
                  Settings Enabled
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-1 w-full sm:w-auto">
              <select
                id="rental-property-selector"
                aria-label="Select active rental property"
                value={selectedProperty?.id || ''}
                onChange={(e) => {
                  onSelectProperty(e.target.value);
                  setConfirmingDelete(false);
                }}
                className="bg-[var(--pf-surface-alt)] border border-[var(--pf-border-strong)] hover:border-[var(--pf-accent)]/60 rounded-[6px] px-3 py-2 text-sm font-semibold text-[var(--pf-ink)] focus:outline-none focus:border-[var(--pf-accent)] cursor-pointer min-h-[44px] sm:min-h-[40px] w-full sm:max-w-md truncate transition"
              >
                {properties.map((prop) => (
                  <option key={prop.id} value={prop.id}>
                    {prop.name} — {prop.address} ({prop.units.length}{' '}
                    {prop.units.length === 1 ? 'Unit' : 'Units'})
                  </option>
                ))}
              </select>

              {selectedProperty && (
                <div className="hidden lg:flex items-center gap-2 text-xs text-[var(--pf-ink-sec)] ml-1">
                  <span aria-hidden="true">•</span>
                  <span>
                    <strong className="text-[var(--pf-ink)] font-mono">${totalRent.toLocaleString()}/mo</strong> gross rent
                  </span>
                  <span aria-hidden="true">•</span>
                  <span>
                    <strong className="text-[var(--pf-ink)] font-mono">
                      ${selectedProperty.estimatedMarketValue.toLocaleString()}
                    </strong>{' '}
                    value
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Actions - Always available on Rentals tab */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => setIsEditModalOpen(true)}
            className="px-3 py-1.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 hover:text-blue-300 border border-blue-500/30 transition flex items-center gap-1.5 shadow-sm cursor-pointer"
            title="Edit selected property details, mortgage, or units"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit Property</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="px-3.5 py-1.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white transition flex items-center gap-1.5 shadow-sm cursor-pointer"
            title="Add a new rental property to your portfolio"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Property</span>
          </button>

          {properties.length > 1 && (
            <AnimatePresence mode="wait" initial={false}>
              {confirmingDelete ? (
                <motion.div
                  key="confirm-delete"
                  initial={{ opacity: 0, scale: 0.94, x: 4 }}
                  animate={{ opacity: 1, scale: 1, x: 0, transition: SPRING_SNAPPY }}
                  exit={{ opacity: 0, scale: 0.94, x: 4, transition: EXIT_FAST }}
                  className="flex items-center gap-1.5"
                >
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="pf-pressable px-2.5 py-1.5 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="pf-pressable px-2 py-1.5 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-medium text-[var(--pf-ink-sec)] hover:text-[var(--pf-ink)] border border-[var(--pf-border)] transition cursor-pointer"
                  >
                    Cancel
                  </button>
                </motion.div>
              ) : (
                <motion.button
                  key="delete-trigger"
                  type="button"
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1, transition: SPRING_SNAPPY }}
                  exit={{ opacity: 0, scale: 0.92, transition: EXIT_FAST }}
                  onClick={handleDelete}
                  aria-label="Delete selected rental property"
                  className="pf-pressable p-1.5 sm:p-2 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-xl text-xs font-medium text-[#71717A] hover:text-rose-400 hover:bg-rose-500/10 border border-[#27272A] transition cursor-pointer"
                  title="Delete this property from portfolio"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </motion.button>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>

      {/* Add Property Modal (Lazy-loaded on demand) */}
      {isAddModalOpen && (
        <Suspense fallback={null}>
          <RentalPropertyModal
            isOpen={isAddModalOpen}
            onClose={() => setIsAddModalOpen(false)}
            onSave={onAddProperty}
            existingProperty={null}
          />
        </Suspense>
      )}

      {/* Edit Property Modal (Lazy-loaded on demand) */}
      {isEditModalOpen && (
        <Suspense fallback={null}>
          <RentalPropertyModal
            isOpen={isEditModalOpen}
            onClose={() => setIsEditModalOpen(false)}
            onSave={onUpdateProperty}
            existingProperty={selectedProperty}
          />
        </Suspense>
      )}
    </>
  );
}
