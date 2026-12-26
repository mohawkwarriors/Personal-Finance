import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Building, Plus, Trash2, X, DollarSign, Calendar, Check, ShieldCheck, Landmark, Tag } from 'lucide-react';
import clsx from 'clsx';
import { RentalProperty, RentalUnit } from '../../types/rental';
import { useModalBehavior } from '../../hooks/useModalBehavior';
import { getLocalIsoDate } from '../../lib/transactionUtils';

interface RentalPropertyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (property: RentalProperty) => void;
  existingProperty?: RentalProperty | null;
}

function makeDefaultUnits(): RentalUnit[] {
  const yr = new Date().getFullYear();
  return [
    {
      id: `unit-${Date.now()}-1`,
      unitNumber: 'Main Unit',
      tenantName: 'Current Tenant',
      monthlyRent: 2200,
      leaseStartDate: `${yr}-01-01`,
      leaseEndDate: `${yr}-12-31`,
      securityDeposit: 2200,
      status: 'occupied',
      paymentStatus: 'paid',
    },
  ];
}

export function RentalPropertyModal({
  isOpen,
  onClose,
  onSave,
  existingProperty,
}: RentalPropertyModalProps) {
  const modalRef = useModalBehavior(isOpen, onClose);
  const [formError, setFormError] = useState<string | null>(null);

  const isEditing = Boolean(existingProperty);

  const [name, setName] = useState(existingProperty?.name || '');
  const [propertyType, setPropertyType] = useState<RentalProperty['propertyType']>(
    existingProperty?.propertyType || 'single_family'
  );
  // Default to cash purchase per user instruction
  const [financingType, setFinancingType] = useState<'cash' | 'mortgage'>(() => {
    if (existingProperty?.financingType) return existingProperty.financingType;
    if (existingProperty && existingProperty.mortgageBalance > 0) return 'mortgage';
    return 'cash'; // CASH IS DEFAULT
  });
  const [address, setAddress] = useState(existingProperty?.address || '');
  const [city, setCity] = useState(existingProperty?.city || '');
  const [state, setState] = useState(existingProperty?.state || '');
  const [zip, setZip] = useState(existingProperty?.zip || '');

  // Acquire Date (Purchase Date)
  const [acquireDate, setAcquireDate] = useState<string>(() => {
    if (existingProperty?.acquireDate) return existingProperty.acquireDate;
    if (existingProperty?.yearAcquired) return `${existingProperty.yearAcquired}-01-15`;
    return getLocalIsoDate();
  });

  const [purchasePrice, setPurchasePrice] = useState<number>(
    existingProperty?.purchasePrice ?? 350000
  );
  const [estimatedMarketValue, setEstimatedMarketValue] = useState<number>(
    existingProperty?.estimatedMarketValue ?? 380000
  );
  const [landValue, setLandValue] = useState<number>(
    existingProperty?.landValue ?? 70000
  );
  const [mortgageBalance, setMortgageBalance] = useState<number>(
    existingProperty?.mortgageBalance ?? 0
  );
  const [interestRate, setInterestRate] = useState<number>(
    existingProperty?.interestRate ?? 0
  );
  const [monthlyMortgagePI, setMonthlyMortgagePI] = useState<number>(
    existingProperty?.monthlyMortgagePI ?? 0
  );

  // Annual Expenses (HOA, Property Tax, Insurance, and Maintenance are annual)
  const [annualPropertyTax, setAnnualPropertyTax] = useState<number>(() => {
    if (existingProperty?.annualPropertyTax !== undefined) return existingProperty.annualPropertyTax;
    if (existingProperty?.monthlyPropertyTax !== undefined) return existingProperty.monthlyPropertyTax * 12;
    return 3600; // $300/mo * 12 default
  });

  const [annualInsurance, setAnnualInsurance] = useState<number>(() => {
    if (existingProperty?.annualInsurance !== undefined) return existingProperty.annualInsurance;
    if (existingProperty?.monthlyInsurance !== undefined) return existingProperty.monthlyInsurance * 12;
    return 1440; // $120/mo * 12 default
  });

  const [annualHoa, setAnnualHoa] = useState<number>(() => {
    if (existingProperty?.annualHoa !== undefined) return existingProperty.annualHoa;
    if (existingProperty?.monthlyHoa !== undefined) return existingProperty.monthlyHoa * 12;
    return 0;
  });

  const [annualMaintenance, setAnnualMaintenance] = useState<number>(() => {
    if (existingProperty?.annualMaintenance !== undefined) return existingProperty.annualMaintenance;
    return 2400; // $200/mo * 12 default standard
  });

  const [monthlyManagementFee, setMonthlyManagementFee] = useState<number>(
    existingProperty?.monthlyManagementFee ?? 0
  );
  const [isSelfManaged, setIsSelfManaged] = useState<boolean>(
    existingProperty ? existingProperty.isSelfManaged : true
  );
  const [maintenanceReserveFund, setMaintenanceReserveFund] = useState<number>(
    existingProperty?.maintenanceReserveFund ?? 5000
  );
  const [maintenanceReserveTarget, setMaintenanceReserveTarget] = useState<number>(
    existingProperty?.maintenanceReserveTarget ?? 10000
  );
  const [initialCashInvested, setInitialCashInvested] = useState<number>(
    existingProperty?.initialCashInvested ?? (existingProperty?.purchasePrice ?? 350000)
  );

  // Units list with Lease Agreement Start and End Dates
  const [units, setUnits] = useState<RentalUnit[]>(
    () => (Array.isArray(existingProperty?.units) && existingProperty.units.length > 0
      ? existingProperty.units.map((u) => ({ ...u }))
      : makeDefaultUnits())
  );

  // Sync draft state whenever modal opens or target property switches
  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setName(existingProperty?.name || '');
    setPropertyType(existingProperty?.propertyType || 'single_family');
    setFinancingType(
      existingProperty?.financingType ??
        (existingProperty && existingProperty.mortgageBalance > 0 ? 'mortgage' : 'cash')
    );
    setAddress(existingProperty?.address || '');
    setCity(existingProperty?.city || '');
    setState(existingProperty?.state || '');
    setZip(existingProperty?.zip || '');
    setAcquireDate(
      existingProperty?.acquireDate ||
        (existingProperty?.yearAcquired ? `${existingProperty.yearAcquired}-01-15` : getLocalIsoDate())
    );
    setPurchasePrice(existingProperty?.purchasePrice ?? 350000);
    setEstimatedMarketValue(existingProperty?.estimatedMarketValue ?? 380000);
    setLandValue(existingProperty?.landValue ?? 70000);
    setMortgageBalance(existingProperty?.mortgageBalance ?? 0);
    setInterestRate(existingProperty?.interestRate ?? 0);
    setMonthlyMortgagePI(existingProperty?.monthlyMortgagePI ?? 0);
    setAnnualPropertyTax(
      existingProperty?.annualPropertyTax !== undefined
        ? existingProperty.annualPropertyTax
        : existingProperty?.monthlyPropertyTax !== undefined
          ? existingProperty.monthlyPropertyTax * 12
          : 3600
    );
    setAnnualInsurance(
      existingProperty?.annualInsurance !== undefined
        ? existingProperty.annualInsurance
        : existingProperty?.monthlyInsurance !== undefined
          ? existingProperty.monthlyInsurance * 12
          : 1440
    );
    setAnnualHoa(
      existingProperty?.annualHoa !== undefined
        ? existingProperty.annualHoa
        : existingProperty?.monthlyHoa !== undefined
          ? existingProperty.monthlyHoa * 12
          : 0
    );
    setAnnualMaintenance(existingProperty?.annualMaintenance ?? 2400);
    setMonthlyManagementFee(existingProperty?.monthlyManagementFee ?? 0);
    setIsSelfManaged(existingProperty ? existingProperty.isSelfManaged : true);
    setMaintenanceReserveFund(existingProperty?.maintenanceReserveFund ?? 5000);
    setMaintenanceReserveTarget(existingProperty?.maintenanceReserveTarget ?? 10000);
    setInitialCashInvested(
      existingProperty?.initialCashInvested ?? (existingProperty?.purchasePrice ?? 350000)
    );
    setUnits(
      Array.isArray(existingProperty?.units) && existingProperty.units.length > 0
        ? existingProperty.units.map((u) => ({ ...u }))
        : makeDefaultUnits()
    );
  }, [isOpen, existingProperty?.id]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleAddUnit = () => {
    const newUnitNum = units.length + 1;
    const now = new Date();
    const oneYearLater = new Date();
    oneYearLater.setFullYear(now.getFullYear() + 1);
    const unitLabel = newUnitNum <= 26 ? `Unit ${String.fromCharCode(64 + newUnitNum)}` : `Unit ${newUnitNum}`;

    setUnits([
      ...units,
      {
        id: `unit-${Date.now()}-${newUnitNum}`,
        unitNumber: unitLabel,
        tenantName: 'Vacant / New Tenant',
        monthlyRent: 1500,
        leaseStartDate: getLocalIsoDate(now),
        leaseEndDate: getLocalIsoDate(oneYearLater),
        securityDeposit: 1500,
        status: 'vacant',
        paymentStatus: 'pending',
      },
    ]);
  };

  const handleRemoveUnit = (id: string) => {
    if (units.length <= 1) {
      setFormError('A property must have at least 1 unit.');
      return;
    }
    setFormError(null);
    setUnits(units.filter((u) => u.id !== id));
  };

  const handleUnitChange = (id: string, field: keyof RentalUnit, value: any) => {
    setUnits(
      units.map((u) => {
        if (u.id === id) {
          return { ...u, [field]: value };
        }
        return u;
      })
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim()) {
      setFormError('Please fill in Property Name and Address.');
      return;
    }
    setFormError(null);

    const isCash = financingType === 'cash';
    const parsedYear = acquireDate ? parseInt(acquireDate.split('-')[0], 10) || new Date().getFullYear() : new Date().getFullYear();
    const safeInitialCash = Number.isFinite(Number(initialCashInvested))
      ? Number(initialCashInvested)
      : Number(purchasePrice) || 0;

    const saved: RentalProperty = {
      id: existingProperty?.id || `prop-${Date.now()}`,
      name: name.trim(),
      address: address.trim(),
      city: city.trim(),
      state: state.trim(),
      zip: zip.trim(),
      propertyType,
      financingType,
      acquireDate: acquireDate || `${parsedYear}-01-15`,
      yearAcquired: parsedYear,
      purchasePrice: Number(purchasePrice) || 0,
      estimatedMarketValue: Number(estimatedMarketValue) || 0,
      landValue: Number(landValue) || 0,
      mortgageBalance: isCash ? 0 : Number(mortgageBalance) || 0,
      interestRate: isCash ? 0 : Number(interestRate) || 0,
      monthlyMortgagePI: isCash ? 0 : Number(monthlyMortgagePI) || 0,
      annualPropertyTax: Number(annualPropertyTax) || 0,
      annualInsurance: Number(annualInsurance) || 0,
      annualHoa: Number(annualHoa) || 0,
      annualMaintenance: Number(annualMaintenance) || 0,
      monthlyPropertyTax: (Number(annualPropertyTax) || 0) / 12,
      monthlyInsurance: (Number(annualInsurance) || 0) / 12,
      monthlyHoa: (Number(annualHoa) || 0) / 12,
      monthlyManagementFee: Number(monthlyManagementFee) || 0,
      isSelfManaged,
      maintenanceReserveFund: Number(maintenanceReserveFund) || 0,
      maintenanceReserveTarget: Number(maintenanceReserveTarget) || 0,
      initialCashInvested: safeInitialCash,
      units,
    };

    onSave(saved);
    onClose();
  };

  return createPortal(
    <div
      ref={modalRef}
      className="fixed inset-0 z-[95] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit Rental Property' : 'Add New Rental Property'}
    >
      <div
        className="bg-[var(--pf-surface)] border border-[var(--pf-border-strong)] rounded-[var(--pf-radius-card)] w-full max-w-2xl p-4 sm:p-6 shadow-2xl relative max-h-[90dvh] flex flex-col text-[var(--pf-ink)]"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-3.5 right-3.5 p-2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-[var(--pf-radius-btn)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-ink)] hover:bg-[var(--pf-surface-alt)] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-4 pr-10 shrink-0">
          <div className="w-10 h-10 rounded-full bg-[var(--pf-pos-bg)] border border-[var(--pf-pos)]/25 flex items-center justify-center text-[var(--pf-pos-ink)] shrink-0">
            <Building className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-[var(--pf-ink)]">
              {isEditing ? 'Edit Rental Property' : 'Add New Rental Property'}
            </h3>
            <p className="text-xs text-[var(--pf-ink-sec)]">
              Configure acquire date, valuation, annual expenses (HOA, Tax, Insurance, Maintenance) &amp; lease terms
            </p>
          </div>
        </div>

        {formError && (
          <div role="alert" className="mb-3 px-3 py-2 rounded-[var(--pf-radius-sm)] bg-[var(--pf-neg-bg)] border border-[var(--pf-neg)]/35 text-xs text-[var(--pf-neg-ink)] font-medium shrink-0">
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 flex-1 overflow-y-auto pr-1 text-xs">
          {/* Section 1: Property Identification & Acquisition Date */}
          <div className="p-3.5 rounded-xl bg-[#27272A]/40 border border-[#3F3F46] space-y-3">
            <h4 className="font-semibold text-xs text-[#F4F4F5] uppercase tracking-wider flex items-center gap-1.5">
              <span>1. Property Identification & Acquisition</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[#A1A1AA] mb-1 font-medium">Property Name / Nickname *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Maple Street Duplex"
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-[#A1A1AA] mb-1 font-medium">Property Type</label>
                <select
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500 font-medium"
                >
                  <option value="single_family">Single Family Home</option>
                  <option value="duplex">Duplex (2 Units)</option>
                  <option value="triplex">Triplex (3 Units)</option>
                  <option value="fourplex">Fourplex (4 Units)</option>
                  <option value="condo">Condo / Townhouse</option>
                  <option value="commercial">Commercial / Mixed-Use</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[#A1A1AA] mb-1 font-medium">Street Address *</label>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="e.g. 1044 Maple Ave"
                className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[#A1A1AA] mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Portland"
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                />
              </div>
              <div>
                <label className="block text-[#A1A1AA] mb-1">State</label>
                <input
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="OR"
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                />
              </div>
              <div>
                <label className="block text-[#A1A1AA] mb-1">Zip Code</label>
                <input
                  type="text"
                  value={zip}
                  onChange={(e) => setZip(e.target.value)}
                  placeholder="97201"
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5]"
                />
              </div>
              <div>
                <label className="block text-[#A1A1AA] mb-1 font-medium flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-emerald-400" />
                  <span>Acquire Date *</span>
                </label>
                <input
                  type="date"
                  required
                  value={acquireDate}
                  onChange={(e) => setAcquireDate(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs font-mono focus:border-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Financial Valuation, Financing & Annual Expenses */}
          <div className="p-3.5 rounded-xl bg-[#27272A]/40 border border-[#3F3F46] space-y-3.5">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-xs text-[#F4F4F5] uppercase tracking-wider">
                2. Valuation, Financing & Annual Expenses
              </h4>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium">
                {financingType === 'cash' ? 'Cash Purchase (Default)' : 'Mortgage Financed'}
              </span>
            </div>

            {/* Cash vs Mortgage Financing Selector */}
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1.5 font-medium">
                Financing Method
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#18181B] border border-[#27272A]">
                <button
                  type="button"
                  onClick={() => {
                    setFinancingType('cash');
                    setMortgageBalance(0);
                    setInterestRate(0);
                    setMonthlyMortgagePI(0);
                    setInitialCashInvested(purchasePrice);
                  }}
                  className={clsx(
                    "py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5",
                    financingType === 'cash'
                      ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A]"
                  )}
                >
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>Purchased in Cash (Free & Clear)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFinancingType('mortgage');
                    if (mortgageBalance === 0) {
                      const defaultLoan = Math.round(purchasePrice * 0.75);
                      setMortgageBalance(defaultLoan);
                      setInterestRate(6.5);
                      setMonthlyMortgagePI(Math.round(defaultLoan * 0.00632));
                    }
                  }}
                  className={clsx(
                    "py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5",
                    financingType === 'mortgage'
                      ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
                      : "text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#27272A]"
                  )}
                >
                  <Landmark className="w-3.5 h-3.5" />
                  <span>Financed (Mortgage Loan)</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[#A1A1AA] mb-1 font-medium">Estimated Market Value ($)</label>
                <input
                  type="number"
                  value={estimatedMarketValue}
                  onChange={(e) => setEstimatedMarketValue(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono"
                />
              </div>
              <div>
                <label className="block text-[#A1A1AA] mb-1 font-medium">Original Purchase Price ($)</label>
                <input
                  type="number"
                  value={purchasePrice}
                  onChange={(e) => {
                    const price = parseFloat(e.target.value) || 0;
                    setPurchasePrice(price);
                    if (financingType === 'cash') {
                      setInitialCashInvested(price);
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono"
                />
              </div>
              <div>
                <label className="block text-[#A1A1AA] mb-1 font-medium" title="Land is non-depreciable. (Purchase - Land) = Depreciable building">
                  Land Value ($) (IRS Basis)
                </label>
                <input
                  type="number"
                  value={landValue}
                  onChange={(e) => setLandValue(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono"
                />
              </div>
            </div>

            {/* Conditional Mortgage Fields or Cash Confirmation */}
            {financingType === 'cash' ? (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-400 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-emerald-300">All-Cash Purchase (Free & Clear)</p>
                  <p className="text-[#A1A1AA] text-[11px] leading-relaxed">
                    Property is owned free and clear with 100% net equity. All rental income flows directly as net operating cash flow.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2 p-3 rounded-xl bg-[#18181B] border border-[#27272A]">
                <span className="text-[11px] font-semibold text-blue-400 uppercase tracking-wide">
                  Mortgage Loan Details
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[#A1A1AA] mb-1 font-medium text-xs">Mortgage Balance ($)</label>
                    <input
                      type="number"
                      value={mortgageBalance}
                      onChange={(e) => setMortgageBalance(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A1A1AA] mb-1 font-medium text-xs">Interest Rate (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={interestRate}
                      onChange={(e) => setInterestRate(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[#A1A1AA] mb-1 font-medium text-xs">Monthly P&I Payment ($)</label>
                    <input
                      type="number"
                      value={monthlyMortgagePI}
                      onChange={(e) => setMonthlyMortgagePI(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono text-xs"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Annual Expenses: HOA, Property Tax, Insurance, Maintenance (All Annual) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#F4F4F5] uppercase tracking-wide">
                  Annual Property Expenses & Reserves
                </label>
                <span className="text-[10px] text-[#A1A1AA]">
                  Total: ${(annualPropertyTax + annualInsurance + annualHoa + annualMaintenance).toLocaleString()}/yr (~${Math.round((annualPropertyTax + annualInsurance + annualHoa + annualMaintenance) / 12).toLocaleString()}/mo)
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#A1A1AA] font-medium text-[11px]">Property Tax (Annual)</label>
                    <span className="text-[10px] text-[#71717A]">${Math.round(annualPropertyTax / 12)}/mo</span>
                  </div>
                  <input
                    type="number"
                    value={annualPropertyTax}
                    onChange={(e) => setAnnualPropertyTax(parseFloat(e.target.value) || 0)}
                    placeholder="Annual Tax"
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono text-xs"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#A1A1AA] font-medium text-[11px]">Insurance (Annual)</label>
                    <span className="text-[10px] text-[#71717A]">${Math.round(annualInsurance / 12)}/mo</span>
                  </div>
                  <input
                    type="number"
                    value={annualInsurance}
                    onChange={(e) => setAnnualInsurance(parseFloat(e.target.value) || 0)}
                    placeholder="Annual Ins"
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono text-xs"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#A1A1AA] font-medium text-[11px]">HOA Dues (Annual)</label>
                    <span className="text-[10px] text-[#71717A]">${Math.round(annualHoa / 12)}/mo</span>
                  </div>
                  <input
                    type="number"
                    value={annualHoa}
                    onChange={(e) => setAnnualHoa(parseFloat(e.target.value) || 0)}
                    placeholder="Annual HOA"
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono text-xs"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[#A1A1AA] font-medium text-[11px]">Maintenance (Annual)</label>
                    <span className="text-[10px] text-[#71717A]">${Math.round(annualMaintenance / 12)}/mo</span>
                  </div>
                  <input
                    type="number"
                    value={annualMaintenance}
                    onChange={(e) => setAnnualMaintenance(parseFloat(e.target.value) || 0)}
                    placeholder="Annual Maint"
                    className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1 border-t border-[#27272A]">
              <div>
                <label className="block text-[#A1A1AA] mb-1">Total Initial Cash Invested</label>
                <input
                  type="number"
                  value={initialCashInvested}
                  onChange={(e) => setInitialCashInvested(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[#A1A1AA] mb-1">Maint. Reserve Fund ($)</label>
                <input
                  type="number"
                  value={maintenanceReserveFund}
                  onChange={(e) => setMaintenanceReserveFund(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[#A1A1AA] mb-1">Maint. Reserve Target ($)</label>
                <input
                  type="number"
                  value={maintenanceReserveTarget}
                  onChange={(e) => setMaintenanceReserveTarget(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] font-mono text-xs"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Units & Rental Lease Agreements (Start Date & End Date) */}
          <div className="p-3.5 rounded-xl bg-[#27272A]/40 border border-[#3F3F46] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-semibold text-xs text-[#F4F4F5] uppercase tracking-wider">
                  3. Rental Units & Lease Agreements ({units.length})
                </h4>
                <p className="text-[11px] text-[#A1A1AA]">
                  Set tenant details, monthly rent, and lease agreement start & end dates
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddUnit}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 transition flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Add Unit</span>
              </button>
            </div>

            <div className="space-y-3">
              {units.map((unit, index) => (
                <div
                  key={unit.id}
                  className="p-3.5 rounded-xl bg-[#18181B] border border-[#27272A] hover:border-[#3F3F46] transition-all space-y-2.5"
                >
                  {/* Unit Name, Tenant, Monthly Rent, Status */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] text-[#A1A1AA] mb-0.5">Unit Name / ID</label>
                      <input
                        type="text"
                        value={unit.unitNumber}
                        onChange={(e) => handleUnitChange(unit.id, 'unitNumber', e.target.value)}
                        placeholder="e.g. Unit A"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs font-medium"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[10px] text-[#A1A1AA] mb-0.5">Tenant Name</label>
                      <input
                        type="text"
                        value={unit.tenantName}
                        onChange={(e) => handleUnitChange(unit.id, 'tenantName', e.target.value)}
                        placeholder="e.g. Sarah Jenkins"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] text-[#A1A1AA] mb-0.5">Monthly Rent ($)</label>
                      <div className="relative">
                        <span className="absolute left-2 top-1.5 text-[#71717A] text-xs">$</span>
                        <input
                          type="number"
                          value={unit.monthlyRent}
                          onChange={(e) =>
                            handleUnitChange(unit.id, 'monthlyRent', parseFloat(e.target.value) || 0)
                          }
                          placeholder="Rent"
                          className="w-full pl-5 pr-2 py-1.5 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs font-mono"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] text-[#A1A1AA] mb-0.5">Status</label>
                      <select
                        value={unit.status}
                        onChange={(e) => handleUnitChange(unit.id, 'status', e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs font-medium"
                      >
                        <option value="occupied">Occupied</option>
                        <option value="vacant">Vacant</option>
                        <option value="notice_given">Notice Given</option>
                      </select>
                    </div>
                  </div>

                  {/* Lease Agreement Start Date, End Date, Security Deposit & Delete */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-2 border-t border-[#27272A]/70">
                    <div className="sm:col-span-4">
                      <label className="block text-[10px] text-emerald-400 mb-0.5 font-medium flex items-center gap-1">
                        <Calendar className="w-2.5 h-2.5" />
                        <span>Lease Agreement Start</span>
                      </label>
                      <input
                        type="date"
                        value={unit.leaseStartDate || ''}
                        onChange={(e) => handleUnitChange(unit.id, 'leaseStartDate', e.target.value)}
                        className="w-full px-2 py-1 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs font-mono"
                      />
                    </div>

                    <div className="sm:col-span-4">
                      <label className="block text-[10px] text-emerald-400 mb-0.5 font-medium flex items-center gap-1">
                        <Calendar className="w-2.5 h-2.5" />
                        <span>Lease Agreement End</span>
                      </label>
                      <input
                        type="date"
                        value={unit.leaseEndDate || ''}
                        onChange={(e) => handleUnitChange(unit.id, 'leaseEndDate', e.target.value)}
                        className="w-full px-2 py-1 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs font-mono"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[10px] text-[#A1A1AA] mb-0.5">Deposit ($)</label>
                      <input
                        type="number"
                        value={unit.securityDeposit || 0}
                        onChange={(e) =>
                          handleUnitChange(unit.id, 'securityDeposit', parseFloat(e.target.value) || 0)
                        }
                        placeholder="Security Deposit"
                        className="w-full px-2 py-1 rounded-lg bg-[#27272A] border border-[#3F3F46] text-[#F4F4F5] text-xs font-mono"
                      />
                    </div>

                    <div className="sm:col-span-1 flex justify-end items-end pt-3 sm:pt-0">
                      {units.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove ${unit.unitNumber || 'unit'}`}
                          onClick={() => handleRemoveUnit(unit.id)}
                          className="p-2 sm:p-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center rounded-[var(--pf-radius-btn)] text-[var(--pf-ink-muted)] hover:text-[var(--pf-neg-ink)] hover:bg-[var(--pf-neg-bg)] transition cursor-pointer"
                          title="Remove unit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--pf-border)] shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="pf-pressable px-4 py-2 min-h-[40px] sm:min-h-0 rounded-[var(--pf-radius-btn)] text-xs font-medium bg-[var(--pf-surface-alt)] hover:bg-[var(--pf-active-bg)] text-[var(--pf-ink)] border border-[var(--pf-border-strong)] transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="pf-pressable px-5 py-2 min-h-[40px] sm:min-h-0 rounded-[var(--pf-radius-btn)] text-xs font-semibold bg-[var(--pf-pos)] hover:opacity-90 text-[var(--pf-on-pos)] transition shadow-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{isEditing ? 'Save Changes' : 'Create Property'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
