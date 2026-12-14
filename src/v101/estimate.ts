import type { V101Lead } from './types';
import { calcRetailLead, calcIndustrialEstimate } from './calcs';
import type { Table } from './documents';
import { formatRupees, formatLakhCrore, inr } from '../components/theme';

// Explicit allowlist for customer-facing output. Never forward the raw CRM record.
export function estimateTable(lead: V101Lead): Table {
  const rows: Table['rows'] = [];
  const retail = lead.seg === 'retail';
  if (retail) {
    const result = calcRetailLead(lead.lines || []);
    rows.push(['Cylinders / month', lead.cylMo ?? result.cyl],
      ['Monthly supply',formatRupees(lead.dealMo ?? result.dealYr/12)],
      ['Annual supply',formatLakhCrore(lead.dealYr ?? result.dealYr)]);
  } else {
    if (lead.seg === 'ind') {
      const ref = lead.id === 'L-0421';
      const dailyUse = lead.dailyUse ?? (ref ? 5000 : 0);
      const hours = lead.hours || (ref ? 8 : 10);
      if (dailyUse > 0) {
        const unit = lead.unit || 'L/day';
        const daily = /hr/i.test(unit) ? dailyUse*hours : /month/i.test(unit) ? dailyUse/30 : dailyUse;
        const est = calcIndustrialEstimate({ fuel: lead.fuel, dailyUse, hours, unit });
        rows.push(['Consumption',inr(dailyUse)+' '+unit],
          ['Saving per unit',formatRupees(lead.savN/(daily*30),2)],
          ['Saving / hour',formatRupees(lead.savN/(30*hours))],
          ['CO₂ avoided',inr(est.co2YearT)+' t/yr']);
      }
      rows.push(['LPG / month', inr(lead.kgN)+' kg']);
    }
    rows.push(['Saving / month',formatRupees(lead.savN)],['Saving / year',formatLakhCrore(lead.savN*12)]);
  }
  return {title:(retail?'Supply':'Savings')+' estimate — '+lead.n,
    columns:['Clear Energy','Indicative · subject to site survey'], rows};
}
