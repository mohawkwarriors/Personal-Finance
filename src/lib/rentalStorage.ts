import { RentalProperty, MaintenanceExpense, RentalCalculations, PropertyUpgrade } from '../types/rental';

const RENTAL_STORAGE_KEY = 'personal_finance_rental_properties_v1';
const LEGACY_RENTAL_STORAGE_KEY = 'persoanal_finance_rental_properties_v1';
const EXPENSES_STORAGE_KEY = 'personal_finance_rental_expenses_v1';
const LEGACY_EXPENSES_STORAGE_KEY = 'persoanal_finance_rental_expenses_v1';
const UPGRADES_STORAGE_KEY = 'personal_finance_rental_upgrades_v1';
const LEGACY_UPGRADES_STORAGE_KEY = 'persoanal_finance_rental_upgrades_v1';

export const SAMPLE_RENTAL_PROPERTIES: RentalProperty[] = [
  {
    id: 'prop-1',
    name: 'Evergreen Heights Duplex',
    address: '742 Evergreen Terrace, Unit A & B',
    city: 'Portland',
    state: 'OR',
    zip: '97201',
    propertyType: 'duplex',
    financingType: 'cash', // Purchased 100% in cash (Free & Clear)
    acquireDate: '2021-04-15',
    yearAcquired: 2021,
    purchasePrice: 375000,
    estimatedMarketValue: 435000,
    landValue: 75000, // $300k building value -> $10,909/yr 27.5-yr depreciation
    mortgageBalance: 0,
    interestRate: 0,
    monthlyMortgagePI: 0,
    annualPropertyTax: 4080.00, // $340.00/mo * 12
    annualInsurance: 1500.00,   // $125.00/mo * 12
    annualHoa: 0.00,
    annualMaintenance: 2400.00, // $200.00/mo * 12
    monthlyPropertyTax: 340.00,
    monthlyInsurance: 125.00,
    monthlyHoa: 0.00,
    monthlyManagementFee: 0.00,
    isSelfManaged: true,
    maintenanceReserveFund: 6850.00,
    maintenanceReserveTarget: 10000.00,
    initialCashInvested: 375000.00, // 100% Cash Purchase
    units: [
      {
        id: 'unit-1',
        unitNumber: 'Unit A (Upper 2BD/1BA)',
        tenantName: 'Sarah Jenkins',
        monthlyRent: 1650.00,
        leaseStartDate: '2026-07-01',
        leaseEndDate: '2027-06-30',
        securityDeposit: 1650.00,
        status: 'occupied',
        paymentStatus: 'paid',
        lastPaymentDate: '2026-09-01',
        tenantPhone: '(503) 555-0149',
        tenantEmail: 'sarah.j@example.com',
      },
      {
        id: 'unit-2',
        unitNumber: 'Unit B (Garden 1BD/1BA)',
        tenantName: 'Marcus & Maya Vance',
        monthlyRent: 1400.00,
        leaseStartDate: '2025-11-01',
        leaseEndDate: '2026-10-31',
        securityDeposit: 1400.00,
        status: 'occupied',
        paymentStatus: 'paid',
        lastPaymentDate: '2026-09-01',
        tenantPhone: '(503) 555-0182',
        tenantEmail: 'm.vance@example.com',
      },
    ],
  },
];

export const DEFAULT_RENTAL_PROPERTIES: RentalProperty[] = SAMPLE_RENTAL_PROPERTIES;

export const SAMPLE_MAINTENANCE_EXPENSES: MaintenanceExpense[] = [
  {
    id: 'maint-1',
    propertyId: 'prop-1',
    date: '2026-08-14',
    title: 'Water Heater Pressure Valve Replacement (Unit B)',
    category: 'plumbing',
    amount: 280.00,
    taxDeductibleType: 'immediate_expense',
    status: 'completed',
    vendor: 'Cascade Plumbing LLC',
    notes: 'Replaced corroded pressure relief valve and flushed sediment.',
  },
  {
    id: 'maint-2',
    propertyId: 'prop-1',
    date: '2026-06-02',
    title: 'Annual Dual Heat Pump Tune-up & MERV 11 Filters',
    category: 'hvac',
    amount: 195.00,
    taxDeductibleType: 'immediate_expense',
    status: 'completed',
    vendor: 'Northwest Air Pros',
    notes: 'Refrigerant levels verified optimal on both compressors.',
  },
  {
    id: 'maint-3',
    propertyId: 'prop-1',
    date: '2026-03-20',
    title: 'Keyless Smart Deadbolt Installation (Both Units)',
    category: 'repairs',
    amount: 340.00,
    taxDeductibleType: 'immediate_expense',
    status: 'completed',
    vendor: 'Schlage / Direct Install',
    notes: 'Eliminates re-keying costs upon tenant turnover.',
  },
  {
    id: 'maint-4',
    propertyId: 'prop-1',
    date: '2025-10-12',
    title: 'Architectural Gutter Guard System & Roof Sealing',
    category: 'capital_improvement',
    amount: 1250.00,
    taxDeductibleType: 'depreciable_capex',
    status: 'completed',
    vendor: 'Apex Exterior Solutions',
    notes: '25-year micro-mesh leaf barrier to prevent winter water overflow.',
  },
];

export const DEFAULT_MAINTENANCE_EXPENSES: MaintenanceExpense[] = SAMPLE_MAINTENANCE_EXPENSES;

export const SAMPLE_PROPERTY_UPGRADES: PropertyUpgrade[] = [
  {
    id: 'upg-1',
    propertyId: 'prop-1',
    title: 'Dual-Zone Ductless Mini-Split Heat Pump (Inverter)',
    description: 'High-efficiency 22 SEER dual condenser & indoor air handlers replacing aging electric baseboard heating. Provides zoned heating & AC for both units.',
    category: 'hvac',
    completionDate: '2026-07-15',
    totalCost: 8450.00,
    contractorOrVendor: 'Apex Climate Solutions LLC',
    invoiceOrReceiptNumber: 'INV-2026-8819',
    paymentMethod: 'Credit Card (Chase Sapphire)',
    taxTreatment: 'capital_improvement_27_5',
    taxYear: 2026,
    notes: 'Energy Star certified. Closed permit #2026-441-MECH with city inspector. Increases building basis for 27.5-yr MACRS.',
    adjustedBasisImpact: true,
    receiptAttachment: {
      fileName: 'invoice_apex_heatpump_2026.pdf',
      fileType: 'application/pdf',
      fileSize: 420000,
      uploadDate: '2026-07-16',
    },
  },
  {
    id: 'upg-2',
    propertyId: 'prop-1',
    title: 'Kitchen Quartz Countertops & Deep Undermount Sink (Unit A)',
    description: 'Custom fabricated Calacatta Gold quartz countertops, 4-inch matching backsplash, stainless 16-gauge undermount sink and brushed nickel pull-down sprayer faucet.',
    category: 'kitchen',
    completionDate: '2026-06-20',
    totalCost: 4200.00,
    contractorOrVendor: 'Pacific Granite & Stone Inc.',
    invoiceOrReceiptNumber: 'REC-44102',
    paymentMethod: 'Bank Transfer / ACH',
    taxTreatment: 'capital_improvement_27_5',
    taxYear: 2026,
    notes: 'Substantial permanent improvement over original laminate counters. Depreciable over 27.5 years.',
    adjustedBasisImpact: true,
    receiptAttachment: {
      fileName: 'quartz_countertops_receipt.jpg',
      fileType: 'image/jpeg',
      fileSize: 285000,
      uploadDate: '2026-06-21',
    },
  },
  {
    id: 'upg-3',
    propertyId: 'prop-1',
    title: 'Waterproof Luxury Vinyl Plank (LVP) Flooring Throughout (Unit A)',
    description: 'Commercial-grade 20mil wear layer waterproof LVP installed across living room, hallways, and kitchen with acoustic foam underlayment.',
    category: 'flooring',
    completionDate: '2026-05-12',
    totalCost: 3100.00,
    contractorOrVendor: 'Cascade Hardwoods & Tile',
    invoiceOrReceiptNumber: 'INV-5519-FLOOR',
    paymentMethod: 'Checking Debit',
    taxTreatment: 'capital_improvement_27_5',
    taxYear: 2026,
    notes: 'Replaced worn 12-year-old carpet with durable rental flooring to reduce future maintenance.',
    adjustedBasisImpact: true,
    receiptAttachment: {
      fileName: 'lvp_flooring_contractor_invoice.pdf',
      fileType: 'application/pdf',
      fileSize: 310000,
      uploadDate: '2026-05-13',
    },
  },
  {
    id: 'upg-4',
    propertyId: 'prop-1',
    title: 'Energy Star Stainless Refrigerator & Range Suite (Unit B)',
    description: 'Brand new Whirlpool stainless steel French door refrigerator and electric smooth-top range with air fry.',
    category: 'appliances',
    completionDate: '2026-04-05',
    totalCost: 1450.00,
    contractorOrVendor: 'Home Depot Pro Commercial',
    invoiceOrReceiptNumber: 'HD-PRO-992147',
    paymentMethod: 'Credit Card',
    taxTreatment: 'de_minimis_safe_harbor',
    taxYear: 2026,
    notes: 'Total invoice under $2,500 threshold per invoice line item. Electing IRS De Minimis Safe Harbor under Treas. Reg. § 1.263(a)-1(f) to expense 100% in 2026 tax year.',
    adjustedBasisImpact: false,
    receiptAttachment: {
      fileName: 'homedepot_appliance_receipt.jpg',
      fileType: 'image/jpeg',
      fileSize: 195000,
      uploadDate: '2026-04-05',
    },
  },
];

export const DEFAULT_PROPERTY_UPGRADES: PropertyUpgrade[] = SAMPLE_PROPERTY_UPGRADES;

export function getSampleRentalBundle(): {
  properties: RentalProperty[];
  expenses: MaintenanceExpense[];
  upgrades: PropertyUpgrade[];
} {
  return {
    properties: SAMPLE_RENTAL_PROPERTIES.map((p) => ({
      ...p,
      units: p.units.map((u) => ({ ...u })),
    })),
    expenses: SAMPLE_MAINTENANCE_EXPENSES.map((e) => ({ ...e })),
    upgrades: SAMPLE_PROPERTY_UPGRADES.map((u) => ({
      ...u,
      receiptAttachment: u.receiptAttachment ? { ...u.receiptAttachment } : undefined,
    })),
  };
}

const SAFE_RECEIPT_DATA_URL_RE = /^data:(image\/(jpeg|jpg|png|webp|gif)|application\/pdf);base64,[a-zA-Z0-9+/=\s]+$/i;

export function isSafeReceiptDataUrl(url: unknown): url is string {
  return typeof url === 'string' && SAFE_RECEIPT_DATA_URL_RE.test(url.trim());
}

function sanitizeUpgradeReceipt(u: any): PropertyUpgrade {
  if (u?.receiptAttachment?.dataUrl && !isSafeReceiptDataUrl(u.receiptAttachment.dataUrl)) {
    return {
      ...u,
      receiptAttachment: {
        ...u.receiptAttachment,
        dataUrl: undefined,
      },
    };
  }
  return u;
}

export function loadPropertyUpgrades(): PropertyUpgrade[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      localStorage.getItem(UPGRADES_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_UPGRADES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((u: any) => u && typeof u === 'object').map(sanitizeUpgradeReceipt);
  } catch {
    try {
      localStorage.removeItem(UPGRADES_STORAGE_KEY);
      localStorage.removeItem(LEGACY_UPGRADES_STORAGE_KEY);
    } catch {}
    return [];
  }
}

export function savePropertyUpgrades(upgrades: PropertyUpgrade[]): void {
  if (typeof window === 'undefined') return;
  try {
    const payload = JSON.stringify(upgrades);
    localStorage.setItem(UPGRADES_STORAGE_KEY, payload);
    localStorage.removeItem(LEGACY_UPGRADES_STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to save property upgrades to localStorage', err);
  }
  const now = Date.now();
  markLocalRentalUpdatedAt(now);
  notifyRentalDataUpdated();
  fetch('/api/account-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rentalUpgrades: upgrades, rentalUpdatedAt: now }),
  }).catch(() => {});
}

export interface TaxUpgradeSummary {
  totalSpent: number;
  basisAdditions: number; // Increases cost basis (depreciated 27.5 / 15 / 5 yr)
  deMinimisDeduction: number; // Expensed immediately under safe harbor in tax year
  routineRepairs: number;
  taxYearTotals: Record<number, number>;
  upgradesCount: number;
  receiptsCount: number;
}

export function calculateTaxUpgradeSummary(upgrades: PropertyUpgrade[]): TaxUpgradeSummary {
  let totalSpent = 0;
  let basisAdditions = 0;
  let deMinimisDeduction = 0;
  let routineRepairs = 0;
  let receiptsCount = 0;
  let validCount = 0;
  const taxYearTotals: Record<number, number> = {};
  const fallbackYear = new Date().getFullYear();

  for (const upg of (Array.isArray(upgrades) ? upgrades : [])) {
    if (!upg || typeof upg !== 'object') continue;
    validCount++;
    const cost = Math.max(0, toFiniteNumber(upg.totalCost, 0));
    totalSpent += cost;

    const parsedDateYear = upg.completionDate
      ? parseInt(String(upg.completionDate).slice(0, 4), 10)
      : NaN;
    const year = toFiniteNumber(upg.taxYear, 0) || (Number.isFinite(parsedDateYear) ? parsedDateYear : fallbackYear);
    taxYearTotals[year] = (taxYearTotals[year] || 0) + cost;

    if (upg.receiptAttachment || upg.receiptAttachmentId) {
      receiptsCount++;
    }

    if (upg.taxTreatment === 'de_minimis_safe_harbor') {
      deMinimisDeduction += cost;
    } else if (upg.taxTreatment === 'routine_repair_schedule_e') {
      routineRepairs += cost;
    } else {
      // 27.5, 15, or 5 year capital improvement
      basisAdditions += cost;
    }
  }

  return {
    totalSpent,
    basisAdditions,
    deMinimisDeduction,
    routineRepairs,
    taxYearTotals,
    upgradesCount: validCount,
    receiptsCount,
  };
}

const RENTAL_UPDATED_AT_KEY = 'personal_finance_rental_updated_at_v1';
export const RENTAL_DATA_UPDATED_EVENT = 'rental-data-updated';

function toFiniteNumber(val: unknown, fallback = 0): number {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function getLocalRentalUpdatedAt(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = Number(localStorage.getItem(RENTAL_UPDATED_AT_KEY) || 0);
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  } catch {
    return 0;
  }
}

function markLocalRentalUpdatedAt(ts: number = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(RENTAL_UPDATED_AT_KEY, String(ts));
  } catch {}
}

function notifyRentalDataUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RENTAL_DATA_UPDATED_EVENT));
  }
}

function createNeutralPropertyTemplate(idx: number): RentalProperty {
  const yr = new Date().getFullYear();
  return {
    id: `prop-${idx + 1}`,
    name: 'Rental Property',
    address: '',
    city: '',
    state: '',
    zip: '',
    propertyType: 'single_family',
    yearAcquired: yr,
    acquireDate: `${yr}-01-15`,
    purchasePrice: 0,
    estimatedMarketValue: 0,
    landValue: 0,
    financingType: 'cash',
    mortgageBalance: 0,
    interestRate: 0,
    monthlyMortgagePI: 0,
    monthlyPropertyTax: 0,
    monthlyInsurance: 0,
    monthlyHoa: 0,
    annualPropertyTax: 0,
    annualInsurance: 0,
    annualHoa: 0,
    annualMaintenance: 0,
    monthlyManagementFee: 0,
    isSelfManaged: true,
    maintenanceReserveFund: 0,
    maintenanceReserveTarget: 10000,
    initialCashInvested: 0,
    units: [],
  };
}

export function loadRentalProperties(): RentalProperty[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      localStorage.getItem(RENTAL_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_RENTAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validObjects = parsed.filter(
      (p: any) => p && typeof p === 'object' && !Array.isArray(p) && (typeof p.name === 'string' || Array.isArray(p.units))
    );
    if (validObjects.length === 0) {
      return [];
    }

    // Normalize properties without bleeding demo property data into user records
    return validObjects.map((p: any, idx: number) => {
      const neutral = createNeutralPropertyTemplate(idx);
      const year = toFiniteNumber(p.yearAcquired, neutral.yearAcquired);
      const acquireDate = p.acquireDate || `${year}-01-15`;
      const annualPropertyTax =
        p.annualPropertyTax !== undefined && p.annualPropertyTax !== null
          ? toFiniteNumber(p.annualPropertyTax, 0)
          : toFiniteNumber(p.monthlyPropertyTax, 0) * 12;
      const annualInsurance =
        p.annualInsurance !== undefined && p.annualInsurance !== null
          ? toFiniteNumber(p.annualInsurance, 0)
          : toFiniteNumber(p.monthlyInsurance, 0) * 12;
      const annualHoa =
        p.annualHoa !== undefined && p.annualHoa !== null
          ? toFiniteNumber(p.annualHoa, 0)
          : toFiniteNumber(p.monthlyHoa, 0) * 12;
      const annualMaintenance =
        p.annualMaintenance !== undefined && p.annualMaintenance !== null
          ? toFiniteNumber(p.annualMaintenance, 0)
          : 2400;
      const units = Array.isArray(p.units)
        ? p.units.filter((u: any) => u && typeof u === 'object')
        : [];
      const mortgageBal = toFiniteNumber(p.mortgageBalance, 0);

      // Migrate legacy demo property with $286,400 mortgage and no explicit financingType
      if (p.financingType === undefined) {
        const isLegacyDemoCash = p.id === 'prop-1' && p.mortgageBalance === 286400;
        if (isLegacyDemoCash || mortgageBal <= 0) {
          return {
            ...neutral,
            ...p,
            id: p.id || `prop-${idx + 1}`,
            units,
            acquireDate,
            yearAcquired: year,
            annualPropertyTax,
            annualInsurance,
            annualHoa,
            annualMaintenance,
            financingType: 'cash' as const,
            mortgageBalance: 0,
            interestRate: 0,
            monthlyMortgagePI: 0,
            initialCashInvested:
              isLegacyDemoCash && p.initialCashInvested === 85000
                ? toFiniteNumber(p.purchasePrice, 0)
                : toFiniteNumber(p.initialCashInvested, toFiniteNumber(p.purchasePrice, 0)),
          };
        }
        return {
          ...neutral,
          ...p,
          id: p.id || `prop-${idx + 1}`,
          units,
          acquireDate,
          yearAcquired: year,
          annualPropertyTax,
          annualInsurance,
          annualHoa,
          annualMaintenance,
          financingType: 'mortgage' as const,
        };
      }
      return {
        ...neutral,
        ...p,
        id: p.id || `prop-${idx + 1}`,
        units,
        acquireDate,
        yearAcquired: year,
        annualPropertyTax,
        annualInsurance,
        annualHoa,
        annualMaintenance,
      };
    });
  } catch {
    try {
      localStorage.removeItem(RENTAL_STORAGE_KEY);
      localStorage.removeItem(LEGACY_RENTAL_STORAGE_KEY);
    } catch {}
    return [];
  }
}

export function saveRentalProperties(properties: RentalProperty[]): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  markLocalRentalUpdatedAt(now);
  try {
    const payload = JSON.stringify(properties);
    localStorage.setItem(RENTAL_STORAGE_KEY, payload);
    localStorage.removeItem(LEGACY_RENTAL_STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to save rental properties to localStorage', err);
  }
  notifyRentalDataUpdated();
  fetch('/api/account-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rentalProperties: properties, rentalUpdatedAt: now }),
  }).catch(() => {});
}

export function loadMaintenanceExpenses(): MaintenanceExpense[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw =
      localStorage.getItem(EXPENSES_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_EXPENSES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e: any) => e && typeof e === 'object');
  } catch {
    try {
      localStorage.removeItem(EXPENSES_STORAGE_KEY);
      localStorage.removeItem(LEGACY_EXPENSES_STORAGE_KEY);
    } catch {}
    return [];
  }
}

export function saveMaintenanceExpenses(expenses: MaintenanceExpense[]): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  markLocalRentalUpdatedAt(now);
  try {
    const payload = JSON.stringify(expenses);
    localStorage.setItem(EXPENSES_STORAGE_KEY, payload);
    localStorage.removeItem(LEGACY_EXPENSES_STORAGE_KEY);
  } catch (err) {
    console.warn('Failed to save rental expenses to localStorage', err);
  }
  notifyRentalDataUpdated();
  fetch('/api/account-settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rentalExpenses: expenses, rentalUpdatedAt: now }),
  }).catch(() => {});
}

export function syncRentalDataFromServer(serverData: any): void {
  if (!serverData || typeof window === 'undefined') return;
  try {
    const localUpdatedAt = getLocalRentalUpdatedAt();
    const serverUpdatedAt = toFiniteNumber(serverData.rentalUpdatedAt ?? serverData.updatedAt, 0);
    // Protect fresh local edits from stale boot GET races when local timestamp is strictly newer
    if (localUpdatedAt > 0 && serverUpdatedAt > 0 && localUpdatedAt > serverUpdatedAt) {
      return;
    }

    let didUpdate = false;
    if (Array.isArray(serverData.rentalProperties)) {
      const payload = JSON.stringify(serverData.rentalProperties);
      localStorage.setItem(RENTAL_STORAGE_KEY, payload);
      localStorage.removeItem(LEGACY_RENTAL_STORAGE_KEY);
      didUpdate = true;
    }
    if (Array.isArray(serverData.rentalExpenses)) {
      const payload = JSON.stringify(serverData.rentalExpenses);
      localStorage.setItem(EXPENSES_STORAGE_KEY, payload);
      localStorage.removeItem(LEGACY_EXPENSES_STORAGE_KEY);
      didUpdate = true;
    }
    if (Array.isArray(serverData.rentalUpgrades)) {
      const sanitized = serverData.rentalUpgrades.map(sanitizeUpgradeReceipt);
      const payload = JSON.stringify(sanitized);
      localStorage.setItem(UPGRADES_STORAGE_KEY, payload);
      localStorage.removeItem(LEGACY_UPGRADES_STORAGE_KEY);
      didUpdate = true;
    }
    if (didUpdate) {
      if (serverUpdatedAt > 0) {
        markLocalRentalUpdatedAt(serverUpdatedAt);
      }
      notifyRentalDataUpdated();
    }
  } catch (e) {
    console.error('Failed to sync rental data from server', e);
  }
}

export function calculateRentalMetrics(
  property: RentalProperty,
  upgrades: PropertyUpgrade[] = [],
  maintenanceExpenses: MaintenanceExpense[] = []
): RentalCalculations {
  const safeUnits = Array.isArray(property?.units) ? property.units : [];
  const grossMonthlyRent = safeUnits.reduce((acc, u) => {
    return u && u.status !== 'vacant' ? acc + Math.max(0, toFiniteNumber(u.monthlyRent, 0)) : acc;
  }, 0);

  const annualGrossRent = grossMonthlyRent * 12;

  // Annual operating expenses converted to monthly (NaN-safe)
  const annualTax =
    property.annualPropertyTax !== undefined && property.annualPropertyTax !== null
      ? Math.max(0, toFiniteNumber(property.annualPropertyTax, 0))
      : Math.max(0, toFiniteNumber(property.monthlyPropertyTax, 0)) * 12;
  const annualIns =
    property.annualInsurance !== undefined && property.annualInsurance !== null
      ? Math.max(0, toFiniteNumber(property.annualInsurance, 0))
      : Math.max(0, toFiniteNumber(property.monthlyInsurance, 0)) * 12;
  const annualHoa =
    property.annualHoa !== undefined && property.annualHoa !== null
      ? Math.max(0, toFiniteNumber(property.annualHoa, 0))
      : Math.max(0, toFiniteNumber(property.monthlyHoa, 0)) * 12;
  const annualMaint =
    property.annualMaintenance !== undefined && property.annualMaintenance !== null
      ? Math.max(0, toFiniteNumber(property.annualMaintenance, 0))
      : 2400;
  const annualMgmt = Math.max(0, toFiniteNumber(property.monthlyManagementFee, 0)) * 12;

  const annualOperatingExpenses = annualTax + annualIns + annualHoa + annualMaint + annualMgmt;
  const monthlyOperatingExpenses = annualOperatingExpenses / 12;

  const isExplicitCash = property.financingType === 'cash';
  const mortgage = isExplicitCash ? 0 : Math.max(0, toFiniteNumber(property.mortgageBalance, 0));
  const monthlyDebtService = isExplicitCash ? 0 : Math.max(0, toFiniteNumber(property.monthlyMortgagePI, 0));
  const totalMonthlyOutflows = monthlyOperatingExpenses + monthlyDebtService;

  // Net Operating Income (NOI) = Gross Operating Income - Operating Expenses (before debt service)
  const monthlyNOI = grossMonthlyRent - monthlyOperatingExpenses;
  const annualNOI = annualGrossRent - annualOperatingExpenses;

  // Net Cash Flow = NOI - Debt Service
  const monthlyNetCashFlow = grossMonthlyRent - totalMonthlyOutflows;
  const annualNetCashFlow = monthlyNetCashFlow * 12;

  const purchasePrice = Math.max(0, toFiniteNumber(property.purchasePrice, 0));
  const marketValue = Math.max(0, toFiniteNumber(property.estimatedMarketValue, 0)) || purchasePrice;
  const capRate = marketValue > 0 ? (annualNOI / marketValue) * 100 : 0;

  const initialInvested =
    Math.max(0, toFiniteNumber(property.initialCashInvested, 0)) ||
    Math.max(0, purchasePrice - mortgage);
  const cashOnCashReturn = initialInvested > 0 ? (annualNetCashFlow / initialInvested) * 100 : 0;

  const loanToValue = marketValue > 0 ? (mortgage / marketValue) * 100 : 0;

  const grossRentMultiplier = annualGrossRent > 0 ? marketValue / annualGrossRent : 0;

  const annualDebtService = monthlyDebtService * 12;
  const dscr = annualDebtService > 0 ? annualNOI / annualDebtService : 0;

  const equity = Math.max(0, marketValue - mortgage);

  // Straight-line 27.5-year / 39-year depreciation + MACRS capital improvements from upgrades (strictly mutually exclusive with immediate write-offs)
  const propUpgrades = (Array.isArray(upgrades) ? upgrades : []).filter(
    (u) => u && typeof u === 'object' && (!u.propertyId || u.propertyId === property.id)
  );
  const isImmediateUpgrade = (u: PropertyUpgrade) =>
    u.taxTreatment === 'de_minimis_safe_harbor' || u.taxTreatment === 'routine_repair_schedule_e';

  const cap27_5 = propUpgrades
    .filter(
      (u) =>
        !isImmediateUpgrade(u) &&
        (u.taxTreatment === 'capital_improvement_27_5' ||
          (u.adjustedBasisImpact &&
            u.taxTreatment !== 'capital_improvement_15' &&
            u.taxTreatment !== 'capital_improvement_5'))
    )
    .reduce((sum, u) => sum + Math.max(0, toFiniteNumber(u.totalCost, 0)), 0);
  const cap15 = propUpgrades
    .filter((u) => u.taxTreatment === 'capital_improvement_15')
    .reduce((sum, u) => sum + Math.max(0, toFiniteNumber(u.totalCost, 0)), 0);
  const cap5 = propUpgrades
    .filter((u) => u.taxTreatment === 'capital_improvement_5')
    .reduce((sum, u) => sum + Math.max(0, toFiniteNumber(u.totalCost, 0)), 0);

  // Scope immediate Schedule E write-offs to the current tax year so prior-year repairs never deduct forever
  const currentTaxYear = new Date().getFullYear();
  const extractYear = (dateStr?: string): number | null => {
    if (!dateStr) return null;
    const m = String(dateStr).match(/^(\d{4})/);
    return m ? Number(m[1]) : null;
  };
  const immediateUpgradeWriteoffs = propUpgrades
    .filter((u) => {
      if (!isImmediateUpgrade(u)) return false;
      const yr = toFiniteNumber(u.taxYear, 0) || extractYear(u.completionDate) || currentTaxYear;
      return yr === currentTaxYear;
    })
    .reduce((sum, u) => sum + Math.max(0, toFiniteNumber(u.totalCost, 0)), 0);

  const propMaint = (Array.isArray(maintenanceExpenses) ? maintenanceExpenses : []).filter(
    (m) => m && typeof m === 'object' && (!m.propertyId || m.propertyId === property.id)
  );
  const immediateMaintDeductions = propMaint
    .filter((m) => {
      if (m.taxDeductibleType !== 'immediate_expense') return false;
      const yr = extractYear(m.date) || currentTaxYear;
      return yr === currentTaxYear;
    })
    .reduce((sum, m) => sum + Math.max(0, toFiniteNumber(m.amount, 0)), 0);
  const capexMaintBasis = propMaint
    .filter((m) => m.taxDeductibleType === 'depreciable_capex')
    .reduce((sum, m) => sum + Math.max(0, toFiniteNumber(m.amount, 0)), 0);

  const recoveryYears = property.propertyType === 'commercial' ? 39 : 27.5;
  const landVal = Math.max(0, toFiniteNumber(property.landValue, 0));
  const depreciableBasis = Math.max(0, purchasePrice - landVal + cap27_5 + capexMaintBasis);
  const annualDepreciation = (depreciableBasis / recoveryYears) + (cap15 / 15) + (cap5 / 5);

  // Schedule E taxable rental income: Gross Rent - OpEx (deduping budgeted vs logged maintenance) - Mortgage Interest - Depreciation - Current-Year Immediate Write-offs
  const interestRatePct = Math.max(0, toFiniteNumber(property.interestRate, 0));
  let estimatedAnnualInterest = 0;
  if (mortgage > 0 && interestRatePct > 0) {
    const monthlyRate = (interestRatePct / 100) / 12;
    if (monthlyDebtService > 0) {
      let runningPrincipal = mortgage;
      for (let m = 0; m < 12 && runningPrincipal > 0; m++) {
        const mInterest = runningPrincipal * monthlyRate;
        const mPrincipal = Math.max(0, monthlyDebtService - mInterest);
        estimatedAnnualInterest += mInterest;
        runningPrincipal = Math.max(0, runningPrincipal - mPrincipal);
      }
    } else {
      estimatedAnnualInterest = mortgage * (interestRatePct / 100);
    }
  } else if (mortgage > 0 && property.interestRate === undefined && monthlyDebtService > 0) {
    estimatedAnnualInterest = monthlyDebtService * 12 * 0.65;
  }

  // Avoid double-deducting budgeted annualMaintenance + logged current-year repairs
  const incrementalMaintAboveBudget = Math.max(0, immediateMaintDeductions - annualMaint);
  const annualOpEx = monthlyOperatingExpenses * 12;
  const immediateDeductions = immediateUpgradeWriteoffs + incrementalMaintAboveBudget;
  const preDepreciationNetIncome = Math.max(0, annualGrossRent - annualOpEx - estimatedAnnualInterest);
  const taxableRentalIncome = Math.max(
    0,
    preDepreciationNetIncome - annualDepreciation - immediateDeductions
  );
  // Tax-shielded income = positive operating profit (after cash OpEx & interest) sheltered by depreciation & current-year write-offs
  const taxShieldedIncome = Math.max(0, preDepreciationNetIncome - taxableRentalIncome);

  const totalUnits = safeUnits.length;
  // Treat both 'occupied' and 'notice_given' as currently occupied (consistent with grossMonthlyRent)
  const occupiedUnits = safeUnits.filter((u) => u && u.status !== 'vacant').length;
  const occupancyRate = totalUnits > 0 ? (occupiedUnits / totalUnits) * 100 : 100;

  return {
    grossMonthlyRent,
    annualGrossRent,
    monthlyOperatingExpenses,
    monthlyDebtService,
    totalMonthlyOutflows,
    monthlyNOI,
    annualNOI,
    monthlyNetCashFlow,
    annualNetCashFlow,
    capRate,
    cashOnCashReturn,
    loanToValue,
    grossRentMultiplier,
    dscr,
    equity,
    annualDepreciation,
    taxShieldedIncome,
    taxableRentalIncome,
    estimatedAnnualInterest,
    immediateDeductions,
    recoveryYears,
    occupancyRate,
  };
}
