export interface RentalUnit {
  id: string;
  unitNumber: string;
  tenantName: string;
  monthlyRent: number;
  leaseStartDate: string;
  leaseEndDate: string;
  securityDeposit: number;
  status: 'occupied' | 'vacant' | 'notice_given';
  paymentStatus: 'paid' | 'pending' | 'late';
  lastPaymentDate?: string;
  tenantPhone?: string;
  tenantEmail?: string;
}

export interface MaintenanceExpense {
  id: string;
  propertyId: string;
  date: string;
  title: string;
  category: 'repairs' | 'capital_improvement' | 'appliance' | 'plumbing' | 'electrical' | 'hvac' | 'landscaping' | 'other';
  amount: number;
  taxDeductibleType: 'immediate_expense' | 'depreciable_capex';
  status: 'completed' | 'in_progress' | 'scheduled';
  vendor?: string;
  notes?: string;
  sourceTransactionId?: string;
  accountName?: string;
}

export type UpgradeCategory =
  | 'hvac'
  | 'kitchen'
  | 'bathroom'
  | 'appliances'
  | 'roofing'
  | 'flooring'
  | 'electrical_plumbing'
  | 'windows_doors'
  | 'exterior_landscaping'
  | 'security_smart'
  | 'other';

export type TaxTreatmentType =
  | 'capital_improvement_27_5'
  | 'capital_improvement_15'
  | 'capital_improvement_5'
  | 'de_minimis_safe_harbor'
  | 'routine_repair_schedule_e';

export interface ReceiptAttachment {
  receiptId?: string; // Server encrypted binary receipt UUID (/api/receipts/:id)
  fileName: string;
  fileType: string;
  fileSize?: number;
  dataUrl?: string; // Legacy inline base64 data URL fallback
  uploadDate: string;
}

export interface PropertyUpgrade {
  id: string;
  propertyId: string;
  title: string;
  description?: string;
  category: UpgradeCategory;
  completionDate: string; // YYYY-MM-DD
  totalCost: number;
  contractorOrVendor: string;
  invoiceOrReceiptNumber?: string;
  paymentMethod?: string;
  taxTreatment: TaxTreatmentType;
  taxYear: number;
  receiptAttachmentId?: string; // Server encrypted binary receipt UUID (/api/receipts/:id)
  receiptAttachment?: ReceiptAttachment;
  notes?: string;
  adjustedBasisImpact: boolean; // True if it increases property capital cost basis
}

export interface RentalProperty {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  propertyType: 'single_family' | 'duplex' | 'triplex' | 'fourplex' | 'condo' | 'commercial';
  financingType?: 'cash' | 'mortgage'; // Default 'cash' (purchased in cash / free & clear)
  acquireDate?: string; // e.g. YYYY-MM-DD
  yearAcquired: number;
  purchasePrice: number;
  estimatedMarketValue: number;
  landValue: number; // For depreciation calculation: (purchasePrice - landValue) / 27.5
  mortgageBalance: number;
  interestRate: number; // e.g. 4.25%
  monthlyMortgagePI: number; // Principal & Interest
  annualPropertyTax: number; // Annual property tax
  annualInsurance: number; // Annual hazard / landlord insurance
  annualHoa: number; // Annual HOA dues
  annualMaintenance: number; // Annual maintenance & repair reserve
  monthlyPropertyTax?: number; // Kept for backwards-compatibility
  monthlyInsurance?: number; // Kept for backwards-compatibility
  monthlyHoa?: number; // Kept for backwards-compatibility
  monthlyManagementFee: number;
  isSelfManaged: boolean;
  maintenanceReserveFund: number;
  maintenanceReserveTarget: number;
  initialCashInvested: number; // Down payment + closing costs for CoC return
  units: RentalUnit[];
}

export interface RentalCalculations {
  grossMonthlyRent: number;
  annualGrossRent: number;
  monthlyOperatingExpenses: number;
  monthlyDebtService: number;
  totalMonthlyOutflows: number;
  monthlyNOI: number;
  annualNOI: number;
  monthlyNetCashFlow: number;
  annualNetCashFlow: number;
  capRate: number;
  cashOnCashReturn: number;
  loanToValue: number;
  grossRentMultiplier: number;
  dscr: number;
  equity: number;
  annualDepreciation: number;
  taxShieldedIncome: number;
  taxableRentalIncome: number;
  estimatedAnnualInterest: number;
  immediateDeductions: number;
  recoveryYears: number;
  occupancyRate: number;
}
