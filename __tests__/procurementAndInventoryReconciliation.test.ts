jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('../src/lib/api', () => ({
  ApiError: class ApiError extends Error {},
  request: jest.fn(),
}));

import {
  computeBoqComparisonSummary,
  evaluateQuoteEligibility,
  landedUnitPrice,
  summarizeQuoteComparison,
  taxPercentFromQuote,
  type ServerQuoteComparisonGroup,
  type ServerVendor,
  type ServerVendorQuote,
} from '../src/services/procurement';
import {
  parseSerialNumbersInput,
  reconcileWarehouseStock,
  validateSerialNumbersForLine,
  type ServerInventoryMovement,
} from '../src/services/inventory';

function mkQuote(partial: Omit<ServerVendorQuote, 'version'> & { version?: number }): ServerVendorQuote {
  return { version: 1, ...partial };
}

function mkMove(partial: Omit<ServerInventoryMovement, 'version'> & { version?: number }): ServerInventoryMovement {
  return { version: 1, ...partial };
}

describe('Procurement vendor comparison & manual-check math', () => {
  const taxRates = [
    { id: 'tax-18', name: 'GST 18%', code: 'GST18', ratePercent: 18 },
    { id: 'tax-12', name: '12%', rate: 12 },
    { id: 'tax-nil', name: 'Nil / Exempt', ratePercent: 0 },
  ];

  const vendorMap = new Map<string, ServerVendor>([
    ['v-alpha', { id: 'v-alpha', name: 'Alpha Thermal', status: 'Active' } as ServerVendor],
    ['v-beta', { id: 'v-beta', name: 'Beta Combustion', status: 'Active' } as ServerVendor],
    ['v-gamma', { id: 'v-gamma', name: 'Gamma Burners', status: 'Blacklisted' } as ServerVendor],
    ['v-delta', { id: 'v-delta', name: 'Delta Spares', status: 'Active' } as ServerVendor],
  ]);

  test('resolves tax percentages across ratePercent, rate, label %, and Nil', () => {
    expect(taxPercentFromQuote({ gstRateId: 'tax-18' } as ServerVendorQuote, taxRates)).toBe(18);
    expect(taxPercentFromQuote({ gstRateId: 'tax-12' } as ServerVendorQuote, taxRates)).toBe(12);
    expect(taxPercentFromQuote({ gstRateId: 'tax-nil' } as ServerVendorQuote, taxRates)).toBe(0);
    // Standard 18% GST default when rate lookup is omitted/unknown
    expect(taxPercentFromQuote({ gstRateId: 'unknown' } as ServerVendorQuote, taxRates)).toBe(18);
  });

  test('calculates landed unit price with extra freight divided by quantity + GST matching manual check', () => {
    // Manual check: Qty = 10, Base = 3000/u, Freight extra = 1000 total (100/u), GST = 18%
    // Landed/u = (3000 + 100) * 1.18 = 3658.00; Line total = 36580.00
    const quote = mkQuote({
      id: 'q1',
      vendorId: 'v-alpha',
      itemId: 'item-burner',
      unitPrice: 3000,
      gstRateId: 'tax-18',
      freightAmount: 1000,
      freightIncluded: false,
      validUntil: '2026-12-31',
    });

    expect(landedUnitPrice(quote, taxRates, 10)).toBe(3658);
    // When freightIncluded = true, extra freight is 0 -> 3000 * 1.18 = 3540
    expect(landedUnitPrice({ ...quote, freightIncluded: true }, taxRates, 10)).toBe(3540);
  });

  test('excludes blacklisted vendors and expired quotes from L1 ranking & BOQ totals', () => {
    const group: ServerQuoteComparisonGroup = {
      itemId: 'item-burner',
      lowestQuoteId: 'q-l1',
      basis: 'unitPrice',
      quotes: [
        // Cheapest price, but Blacklisted vendor -> excluded
        mkQuote({
          id: 'q-black',
          vendorId: 'v-gamma',
          itemId: 'item-burner',
          unitPrice: 2200,
          gstRateId: 'tax-18',
          freightIncluded: true,
          validUntil: '2026-12-31',
        }),
        // Second cheapest, but Expired relative to 2026-06-01 -> excluded
        mkQuote({
          id: 'q-exp',
          vendorId: 'v-delta',
          itemId: 'item-burner',
          unitPrice: 2500,
          gstRateId: 'tax-18',
          freightIncluded: true,
          validUntil: '2026-05-01',
        }),
        // Eligible L1: 3000 + (500/5=100 freight) = 3100 subtotal/u * 1.18 = 3658.00
        mkQuote({
          id: 'q-l1',
          vendorId: 'v-alpha',
          itemId: 'item-burner',
          unitPrice: 3000,
          gstRateId: 'tax-18',
          freightAmount: 500,
          freightIncluded: false,
          validUntil: '2026-12-31',
        }),
        // Eligible L2: 3600 subtotal/u * 1.18 = 4248.00 (+20.0% base over L1)
        mkQuote({
          id: 'q-l2',
          vendorId: 'v-beta',
          itemId: 'item-burner',
          unitPrice: 3600,
          gstRateId: 'tax-18',
          freightIncluded: true,
          validUntil: '2026-12-31',
        }),
      ],
    };

    expect(evaluateQuoteEligibility(group.quotes[0], vendorMap.get('v-gamma'), '2026-06-01')).toEqual({
      eligible: false,
      reason: 'Blacklisted',
    });
    expect(evaluateQuoteEligibility(group.quotes[1], vendorMap.get('v-delta'), '2026-06-01')).toEqual({
      eligible: false,
      reason: 'Expired',
    });

    const summary = summarizeQuoteComparison(group, taxRates, 5, vendorMap, '2026-06-01');
    expect(summary.eligibleQuotes).toHaveLength(2);
    expect(summary.l1?.quote.id).toBe('q-l1');
    expect(summary.l1?.landedUnitPrice).toBe(3658);
    expect(summary.l1?.lineLandedTotal).toBe(18290); // 5 * 3658
    expect(summary.highestEligible?.quote.id).toBe('q-l2');
    expect(summary.highestEligible?.pctAboveL1).toBe(20);
    expect(summary.spreadUnit).toBe(600);
    expect(summary.spreadPct).toBe(20);
    expect(summary.lineSavings).toBe(3000); // 600 * 5

    // Multi-item BOQ totals check (2 items: Burner qty 5 + Vaporiser qty 2)
    const boqGroup2: ServerQuoteComparisonGroup = {
      itemId: 'item-vaporiser',
      lowestQuoteId: 'q-vap-l1',
      basis: 'unitPrice',
      quotes: [
        mkQuote({
          id: 'q-vap-l1',
          vendorId: 'v-beta',
          itemId: 'item-vaporiser',
          unitPrice: 10000,
          gstRateId: 'tax-12',
          freightIncluded: true,
          validUntil: '2026-12-31',
        }),
        mkQuote({
          id: 'q-vap-l2',
          vendorId: 'v-alpha',
          itemId: 'item-vaporiser',
          unitPrice: 12000,
          gstRateId: 'tax-12',
          freightIncluded: true,
          validUntil: '2026-12-31',
        }),
      ],
    };

    const boq = computeBoqComparisonSummary(
      [group, boqGroup2],
      taxRates,
      { 'item-burner': 5, 'item-vaporiser': 2 },
      vendorMap,
      '2026-06-01',
    );
    // Item 1 L1 subtotal = (3000 + 100)*5 = 15,500; landed = 18,290; highest = 3600*5 = 18,000
    // Item 2 L1 subtotal = 10000*2 = 20,000; landed = 22,400; highest = 12000*2 = 24,000
    expect(boq.totalL1Subtotal).toBe(35500);
    expect(boq.totalL1Landed).toBe(40690);
    expect(boq.totalHighestSubtotal).toBe(42000);
    expect(boq.totalSavings).toBe(6500); // 42000 - 35500
    expect(boq.l1PoGroups.get('v-alpha')).toHaveLength(1);
    expect(boq.l1PoGroups.get('v-beta')).toHaveLength(1);
  });
});

describe('Inventory serial validation & LB Nagar / Dulapally stock reconciliation', () => {
  test('parses and validates serial numbers for burners, vaporisers, and regulators', () => {
    const parsed = parseSerialNumbersInput(' brn-001, BRN-002\nbrn-003 ; brn-001 ');
    expect(parsed).toEqual(['BRN-001', 'BRN-002', 'BRN-003']);

    expect(
      validateSerialNumbersForLine({
        serialTracked: true,
        quantity: 2,
        serials: ['BRN-001', 'brn-001'],
      }),
    ).toMatch(/Duplicate serial/i);

    expect(
      validateSerialNumbersForLine({
        serialTracked: true,
        quantity: 3,
        serials: ['VAP-01', 'VAP-02'],
      }),
    ).toMatch(/Enter exactly 3 unique serial numbers/i);

    expect(
      validateSerialNumbersForLine({
        serialTracked: true,
        quantity: -1,
        serials: ['REG-99'],
        availableSourceSerials: ['REG-01', 'REG-02'],
        requireFromSource: true,
      }),
    ).toMatch(/not in source warehouse stock/i);

    expect(
      validateSerialNumbersForLine({
        serialTracked: true,
        quantity: 2,
        serials: ['BRN-101', 'BRN-102'],
        availableSourceSerials: ['BRN-101', 'BRN-102', 'BRN-103'],
        requireFromSource: true,
      }),
    ).toBeNull();
  });

  test('reconciles stock per warehouse (LB Nagar & Dulapally) across open, grn, xfer, issue, ret, adj, and ignores pending/rejected', () => {
    const WH_LBN = 'wh-lb-nagar';
    const WH_DUL = 'wh-dulapally';
    const ITEM_BURNER = 'item-burner';

    const movements: ServerInventoryMovement[] = [
      // 1. Opening at LB Nagar: +5 posted
      mkMove({
        id: 'm-open',
        code: 'OPEN-1',
        type: 'open',
        status: 'posted',
        warehouseId: WH_LBN,
        lines: [{ itemId: ITEM_BURNER, quantity: 5, serialNumbers: ['B1', 'B2', 'B3', 'B4', 'B5'] }],
      }),
      // 2. GRN at LB Nagar: +3 posted -> LB Nagar = 8
      mkMove({
        id: 'm-grn',
        code: 'GRN-1',
        type: 'grn',
        status: 'posted',
        warehouseId: WH_LBN,
        lines: [{ itemId: ITEM_BURNER, quantity: 3, serialNumbers: ['B6', 'B7', 'B8'] }],
      }),
      // 3. Transfer LB Nagar -> Dulapally: 4 posted -> LB Nagar = 4, Dulapally = 4
      mkMove({
        id: 'm-xfer',
        code: 'XFER-1',
        type: 'xfer',
        status: 'posted',
        sourceWarehouseId: WH_LBN,
        destinationWarehouseId: WH_DUL,
        lines: [{ itemId: ITEM_BURNER, quantity: 4, serialNumbers: ['B5', 'B6', 'B7', 'B8'] }],
      }),
      // 4. Customer Issue from Dulapally: 2 delivered -> Dulapally = 2
      mkMove({
        id: 'm-iss-del',
        code: 'ISS-1',
        type: 'issue',
        status: 'delivered',
        warehouseId: WH_DUL,
        leadId: 'lead-cust-1',
        lines: [{ itemId: ITEM_BURNER, quantity: 2, serialNumbers: ['B7', 'B8'] }],
      }),
      // 5. Customer Issue from Dulapally: 1 approved (reserved, still onHand=2, reserved=1, available=1)
      mkMove({
        id: 'm-iss-app',
        code: 'ISS-2',
        type: 'issue',
        status: 'approved',
        warehouseId: WH_DUL,
        leadId: 'lead-cust-2',
        lines: [{ itemId: ITEM_BURNER, quantity: 1 }],
      }),
      // 6. Customer Issue from LB Nagar: 1 dispatched (deducted from LB Nagar onHand -> 3, inTransit = 1)
      mkMove({
        id: 'm-iss-disp',
        code: 'ISS-3',
        type: 'issue',
        status: 'dispatched',
        warehouseId: WH_LBN,
        leadId: 'lead-cust-3',
        lines: [{ itemId: ITEM_BURNER, quantity: 1, serialNumbers: ['B4'] }],
      }),
      // 7. Return into LB Nagar: +1 posted -> LB Nagar onHand = 4
      mkMove({
        id: 'm-ret',
        code: 'RET-1',
        type: 'ret',
        status: 'posted',
        warehouseId: WH_LBN,
        lines: [{ itemId: ITEM_BURNER, quantity: 1, serialNumbers: ['B8'] }],
      }),
      // 8. Negative Adjustment at Dulapally: -1 posted -> Dulapally onHand = 1, reserved = 1, available = 0
      mkMove({
        id: 'm-adj',
        code: 'ADJ-1',
        type: 'adj',
        status: 'posted',
        warehouseId: WH_DUL,
        lines: [{ itemId: ITEM_BURNER, quantity: -1, serialNumbers: ['B6'] }],
      }),
      // 9. Pending Member GRN at LB Nagar (+2) and Pending Adj Out (-1) -> must NOT alter onHand, tracked in pendingIn/pendingOut
      mkMove({
        id: 'm-pend-grn',
        code: 'GRN-2',
        type: 'grn',
        status: 'pending',
        warehouseId: WH_LBN,
        lines: [{ itemId: ITEM_BURNER, quantity: 2, serialNumbers: ['B9', 'B10'] }],
      }),
      mkMove({
        id: 'm-pend-adj',
        code: 'ADJ-2',
        type: 'adj',
        status: 'pending',
        warehouseId: WH_LBN,
        lines: [{ itemId: ITEM_BURNER, quantity: -1, serialNumbers: ['B1'] }],
      }),
      // 10. Rejected GRN -> must be ignored completely
      mkMove({
        id: 'm-rej',
        code: 'GRN-3',
        type: 'grn',
        status: 'rejected',
        warehouseId: WH_LBN,
        lines: [{ itemId: ITEM_BURNER, quantity: 10 }],
      }),
    ];

    const lbn = reconcileWarehouseStock(movements, ITEM_BURNER, WH_LBN);
    // LB Nagar: +5 open +3 grn -4 xferOut -1 dispatched +1 ret = 4 onHand, 0 reserved, 4 available, 1 inTransit
    expect(lbn.opening).toBe(5);
    expect(lbn.receipts).toBe(3);
    expect(lbn.transfersOut).toBe(4);
    expect(lbn.dispatched).toBe(1);
    expect(lbn.returns).toBe(1);
    expect(lbn.onHand).toBe(4);
    expect(lbn.reserved).toBe(0);
    expect(lbn.available).toBe(4);
    expect(lbn.inTransit).toBe(1);
    expect(lbn.pendingIn).toBe(2);
    expect(lbn.pendingOut).toBe(1);

    const dul = reconcileWarehouseStock(movements, ITEM_BURNER, WH_DUL);
    // Dulapally: +4 xferIn -2 delivered -1 adj = 1 onHand, 1 reserved, 0 available
    expect(dul.transfersIn).toBe(4);
    expect(dul.delivered).toBe(2);
    expect(dul.adjustments).toBe(-1);
    expect(dul.onHand).toBe(1);
    expect(dul.reserved).toBe(1);
    expect(dul.available).toBe(0);

    const all = reconcileWarehouseStock(movements, ITEM_BURNER);
    // Across all warehouses: transfer nets to 0, LB Nagar 4 + Dulapally 1 = 5 onHand, 1 reserved, 4 available
    expect(all.onHand).toBe(5);
    expect(all.reserved).toBe(1);
    expect(all.available).toBe(4);
    expect(all.inTransit).toBe(1);
  });
});
