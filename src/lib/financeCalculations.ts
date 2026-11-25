import { FinanceData } from '../types';

export function calculateFinancials(data: FinanceData) {
  const totalAssets = data.assets.reduce((sum, a) => sum + a.value, 0);
  const totalLiabilities = data.liabilities.reduce((sum, l) => sum + l.value, 0);
  const netWorth = totalAssets - totalLiabilities;

  const zakatableAssetsValue = data.assets.filter(a => a.zakatable).reduce((sum, a) => sum + a.value, 0);
  const deductibleLiabilitiesValue = data.liabilities.filter(l => l.deductibleFromZakat).reduce((sum, l) => sum + l.value, 0);
  
  const netZakatableWealth = Math.max(0, zakatableAssetsValue - deductibleLiabilitiesValue);
  const annualZakat = netZakatableWealth * 0.025; 

  const annualSavings = (data.monthlyIncome * 12) - (data.monthlyExpenses * 12) - data.anticipatedTaxesYearly - annualZakat;

  return {
    totalAssets,
    totalLiabilities,
    netWorth,
    netZakatableWealth,
    annualZakat,
    annualSavings,
  };
}

export function calculateProjections(data: FinanceData, years: number = 30) {
  let currentAssets = data.assets.map(a => ({ ...a }));
  let currentLiabilitiesValue = data.liabilities.reduce((sum, l) => sum + l.value, 0);
  
  const projections = [];

  for (let year = 0; year <= years; year++) {
    let totalAssets = currentAssets.reduce((sum, a) => sum + Math.max(0, a.value), 0);

    let zakatableAssetsValue = currentAssets.filter(a => a.zakatable).reduce((sum, a) => sum + Math.max(0, a.value), 0);
    let deductibleLiabilitiesValue = data.liabilities.filter(l => l.deductibleFromZakat).reduce((sum, l) => sum + l.value, 0);
    let netZakatableWealth = Math.max(0, zakatableAssetsValue - deductibleLiabilitiesValue);
    let annualZakat = netZakatableWealth * 0.025; 

    let annualSavings = (data.monthlyIncome * 12) - (data.monthlyExpenses * 12) - data.anticipatedTaxesYearly - annualZakat;

    projections.push({
      year: new Date().getFullYear() + year,
      netWorth: Math.round(totalAssets - currentLiabilitiesValue),
      assets: Math.round(totalAssets),
      liabilities: Math.round(currentLiabilitiesValue),
    });

    currentAssets = currentAssets.map(a => ({
      ...a,
      value: a.value * (1 + ((a.growthRate ?? 0) / 100))
    }));
    
    const savingsAsset = currentAssets.find(a => a.id === 'accumulated_savings');
    if (savingsAsset) {
      savingsAsset.value += annualSavings;
    } else {
      currentAssets.push({
        id: 'accumulated_savings',
        name: 'Accumulated Savings',
        type: 'cash',
        value: annualSavings,
        zakatable: true,
        growthRate: 0
      });
    }
  }

  return projections;
}
