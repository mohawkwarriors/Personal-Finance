import { describe, expect, it } from 'vitest';
import {
  calculateRentalMetrics,
  calculateTaxUpgradeSummary,
  loadMaintenanceExpenses,
  loadPropertyUpgrades,
  loadRentalProperties,
  SAMPLE_RENTAL_PROPERTIES,
} from '../rentalStorage';
import { PropertyUpgrade, RentalProperty } from '../../types/rental';

describe('rentalStorage', () => {
  it('defaults to empty arrays on fresh/SSR installs instead of inflating Net Worth with a sample duplex', () => {
    expect(loadRentalProperties()).toEqual([]);
    expect(loadMaintenanceExpenses()).toEqual([]);
    expect(loadPropertyUpgrades()).toEqual([]);
    expect(SAMPLE_RENTAL_PROPERTIES.length).toBeGreaterThan(0);
  });

  it('computes DSCR, LTV, MACRS 27.5/15/5-yr depreciation, taxShieldedIncome, and excludes vacant units', () => {
    const property: RentalProperty = {
      id: 'p_test',
      name: 'Test Duplex',
      address: '100 Main St',
      city: 'Austin',
      state: 'TX',
      zip: '78701',
      propertyType: 'duplex',
      financingType: 'mortgage',
      yearAcquired: 2024,
      purchasePrice: 300_000,
      estimatedMarketValue: 350_000,
      landValue: 25_000, // 275k building basis -> 10,000/yr at 27.5 yr
      mortgageBalance: 200_000,
      interestRate: 6,
      monthlyMortgagePI: 1_200,
      annualPropertyTax: 3_600,
      annualInsurance: 1_200,
      annualHoa: 0,
      annualMaintenance: 1_200,
      monthlyManagementFee: 0,
      isSelfManaged: true,
      maintenanceReserveFund: 5_000,
      maintenanceReserveTarget: 10_000,
      initialCashInvested: 100_000,
      units: [
        {
          id: 'u1',
          unitNumber: 'Unit A',
          tenantName: 'Tenant A',
          monthlyRent: 2_000,
          leaseStartDate: '2026-01-01',
          leaseEndDate: '2026-12-31',
          securityDeposit: 2_000,
          status: 'occupied',
          paymentStatus: 'paid',
        },
        {
          id: 'u2',
          unitNumber: 'Unit B',
          tenantName: '',
          monthlyRent: 2_000,
          leaseStartDate: '',
          leaseEndDate: '',
          securityDeposit: 0,
          status: 'vacant',
          paymentStatus: 'pending',
        },
      ],
    };

    const upgrades: PropertyUpgrade[] = [
      {
        id: 'up1',
        propertyId: 'p_test',
        title: 'Driveway & Fence',
        category: 'exterior_landscaping',
        completionDate: '2026-04-01',
        totalCost: 15_000,
        contractorOrVendor: 'Fence Co',
        taxTreatment: 'capital_improvement_15',
        taxYear: 2026,
        adjustedBasisImpact: true,
        receiptAttachmentId: 'rcpt-uuid-1',
      },
      {
        id: 'up2',
        propertyId: 'p_test',
        title: 'Appliances',
        category: 'appliances',
        completionDate: '2026-05-01',
        totalCost: 5_000,
        contractorOrVendor: 'Appliance Co',
        taxTreatment: 'capital_improvement_5',
        taxYear: 2026,
        adjustedBasisImpact: true,
      },
    ];

    const m = calculateRentalMetrics(property, upgrades, []);
    expect(m.grossMonthlyRent).toBe(2_000); // Vacant unit excluded
    expect(m.occupancyRate).toBe(50);
    expect(m.loanToValue).toBeCloseTo((200_000 / 350_000) * 100, 2);
    expect(m.annualDepreciation).toBeCloseTo(275_000 / 27.5 + 15_000 / 15 + 5_000 / 5, 1);
    expect(m.recoveryYears).toBe(27.5);
    expect(m.dscr).toBeGreaterThan(0);
    expect(Number.isFinite(m.taxShieldedIncome)).toBe(true);

    const taxSummary = calculateTaxUpgradeSummary(upgrades);
    expect(taxSummary.basisAdditions).toBe(20_000);
    expect(taxSummary.receiptsCount).toBe(1); // Counts receiptAttachmentId
  });

  it('uses 39-yr commercial depreciation and clamps negative/NaN fields safely', () => {
    const commercial: RentalProperty = {
      ...SAMPLE_RENTAL_PROPERTIES[0],
      id: 'p_comm',
      propertyType: 'commercial',
      purchasePrice: 390_000,
      landValue: 0,
      mortgageBalance: -50_000,
      monthlyMortgagePI: -1_000,
      annualPropertyTax: Number.NaN,
    };
    const m = calculateRentalMetrics(commercial, [], []);
    expect(m.recoveryYears).toBe(39);
    expect(m.annualDepreciation).toBeCloseTo(10_000, 1);
    expect(m.monthlyDebtService).toBe(0);
    expect(Number.isFinite(m.monthlyOperatingExpenses)).toBe(true);
  });
});
