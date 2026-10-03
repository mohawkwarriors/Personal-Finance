import React, { useState } from 'react';
import { Building, Plus, Edit2, Trash2, Home, CheckCircle2, ChevronDown } from 'lucide-react';
import { RentalProperty } from '../types/rental';
import { RentalPropertyModal } from './modals/RentalPropertyModal';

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

  // If there's only 1 property and settings mode is OFF, hide the toolbar completely
  if (properties.length <= 1 && !isEditMode) {
    return null;
  }

  const selectedProperty =
    properties.find((p) => p.id === selectedPropertyId) || properties[0] || null;

  const totalUnits = selectedProperty?.units.length || 0;
  const totalRent =
    selectedProperty?.units.reduce((acc, u) => acc + (Number(u.monthlyRent) || 0), 0) || 0;

  const handleDelete = () => {
    if (!selectedProperty) return;
    if (properties.length <= 1) {
      alert('You must keep at least one property in your portfolio. You can edit this property instead.');
      return;
    }
    if (
      confirm(
        `Are you sure you want to delete "${selectedProperty.name}" (${selectedProperty.address})? This will remove all associated lease and maintenance records.`
      )
    ) {
      onDeleteProperty(selectedProperty.id);
    }
  };

  return (
    <>
      <div className="mb-6 p-4 rounded-2xl bg-[#18181B] border border-[#27272A] flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
        {/* Left: Property Selector */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
            <Building className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#A1A1AA] uppercase font-semibold tracking-wider">
                Active Rental Property
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#27272A] text-emerald-400 font-mono font-medium border border-[#3F3F46]">
                {properties.length} {properties.length === 1 ? 'Property' : 'Properties'}
              </span>
              {isEditMode && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 font-medium border border-blue-500/30">
                  Settings Enabled
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 mt-1 w-full sm:w-auto">
              <select
                id="rental-property-selector"
                value={selectedProperty?.id || ''}
                onChange={(e) => onSelectProperty(e.target.value)}
                className="bg-[#27272A] border border-[#3F3F46] hover:border-emerald-500/50 rounded-xl px-3 py-2 text-sm font-semibold text-[#F4F4F5] focus:outline-none focus:border-emerald-500 cursor-pointer min-h-[44px] w-full sm:max-w-md truncate transition"
              >
                {properties.map((prop) => (
                  <option key={prop.id} value={prop.id}>
                    {prop.name} — {prop.address} ({prop.units.length}{' '}
                    {prop.units.length === 1 ? 'Unit' : 'Units'})
                  </option>
                ))}
              </select>

              {selectedProperty && (
                <div className="hidden lg:flex items-center gap-2 text-xs text-[#A1A1AA] ml-1">
                  <span>•</span>
                  <span>
                    <strong className="text-[#F4F4F5] font-mono">${totalRent.toLocaleString()}/mo</strong> gross rent
                  </span>
                  <span>•</span>
                  <span>
                    <strong className="text-[#F4F4F5] font-mono">
                      ${selectedProperty.estimatedMarketValue.toLocaleString()}
                    </strong>{' '}
                    value
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Actions - ONLY visible when Settings mode (isEditMode) is enabled */}
        {isEditMode && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap animate-fadeIn">
            <button
              onClick={() => setIsEditModalOpen(true)}
              className="px-3 py-1.5 sm:py-2 rounded-xl text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 hover:text-blue-300 border border-blue-500/30 transition flex items-center gap-1.5 shadow-sm"
              title="Edit selected property details, mortgage, or units"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Property</span>
            </button>

            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition flex items-center gap-1.5 shadow-sm"
              title="Add a new rental property to your portfolio"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Property</span>
            </button>

            {properties.length > 1 && (
              <button
                onClick={handleDelete}
                className="p-1.5 sm:p-2 rounded-xl text-xs font-medium text-[#71717A] hover:text-rose-400 hover:bg-rose-500/10 border border-[#27272A] transition"
                title="Delete this property from portfolio"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Add Property Modal */}
      <RentalPropertyModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSave={onAddProperty}
        existingProperty={null}
      />

      {/* Edit Property Modal */}
      <RentalPropertyModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onSave={onUpdateProperty}
        existingProperty={selectedProperty}
      />
    </>
  );
}
