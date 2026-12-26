const mockRequest = jest.fn();

jest.mock('../src/lib/api', () => {
  class ApiError extends Error {
    constructor(
      message: string,
      public readonly status: number,
      public readonly code?: string,
      public readonly fields?: unknown,
    ) {
      super(message);
    }
  }
  return {
    ApiError,
    request: (...args: unknown[]) => mockRequest(...args),
  };
});

import { ApiError } from '../src/lib/api';
import {
  addVendorContact,
  addVendorDocument,
  addVendorQuote,
  compareQuotes,
  createPurchaseOrder,
  createVendor,
  getProcurementLookups,
  getVendorBankDetails,
  landedUnitPrice,
  listVendors,
  ratePurchaseOrder,
  updateVendorBankDetails,
  updateVendorStatus,
  uploadUploadedFile,
} from '../src/services/procurement';
import {
  approveInventoryMovement,
  createGoodsReceipt,
  createItemRequest,
  createMaterialRequest,
  createStockTransfer,
  deliverInventoryMovement,
  dispatchInventoryMovement,
  getInventoryLookups,
  getInventorySerials,
  getInventoryStock,
  listAllItems,
  rejectInventoryMovement,
  rejectItemRequest,
  upsertInventoryReorderLevel,
} from '../src/services/inventory';

describe('procurement service', () => {
  beforeEach(() => {
    mockRequest.mockReset();
    mockRequest.mockResolvedValue({ data: [] });
  });

  it('lists and creates vendors with sanitized strict fields', async () => {
    await listVendors({ page: 1, pageSize: 50, search: 'Madas' });
    expect(mockRequest).toHaveBeenCalledWith('/vendors?page=1&pageSize=50&search=Madas', { signal: undefined });

    await createVendor({
      name: '  Madas Controls Pvt Ltd ',
      vendorTypeId: 'vt-1',
      categoryIds: ['vc-1'],
      gstin: '  ',
      leadTimeDays: 5,
      creditLimit: 300000,
    });
    expect(mockRequest).toHaveBeenCalledWith('/vendors', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Madas Controls Pvt Ltd',
        vendorTypeId: 'vt-1',
        categoryIds: ['vc-1'],
        leadTimeDays: '5',
        creditLimit: '300000',
      }),
    });
  });

  it('guards /vendors/:id/bank-details to ADMIN only', async () => {
    const nonAdmin = await getVendorBankDetails('v-1', 'MANAGER');
    expect(nonAdmin.data).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();

    mockRequest.mockResolvedValueOnce({
      data: {
        accountHolderName: 'Madas Controls',
        bankName: 'HDFC',
        accountNumber: '****1234',
        ifsc: 'HDFC0000123',
      },
    });
    const admin = await getVendorBankDetails('v-1', 'ADMIN');
    expect(admin.data?.bankName).toBe('HDFC');
    expect(mockRequest).toHaveBeenCalledWith('/vendors/v-1/bank-details', { signal: undefined });

    mockRequest.mockRejectedValueOnce(new ApiError('Forbidden', 403));
    const forbidden = await getVendorBankDetails('v-1', 'ADMIN');
    expect(forbidden.data).toBeNull();
  });

  it('updates status, contacts, documents, quotes, comparisons, POs, and ratings', async () => {
    await updateVendorStatus('v-1', 'Blacklisted', 2, 'Compliance issue');
    expect(mockRequest).toHaveBeenCalledWith('/vendors/v-1/status', {
      method: 'PATCH',
      body: JSON.stringify({ statusId: 'Blacklisted', reason: 'Compliance issue', version: 2 }),
    });

    await updateVendorBankDetails('v-1', {
      accountHolderName: 'Holder',
      bankName: 'ICICI',
      accountNumber: '12345678',
      ifsc: 'ICIC0000001',
      version: 2,
    });
    expect(mockRequest).toHaveBeenCalledWith('/vendors/v-1/bank-details', {
      method: 'PUT',
      body: JSON.stringify({
        accountHolderName: 'Holder',
        bankName: 'ICICI',
        accountNumber: '12345678',
        ifsc: 'ICIC0000001',
        version: 2,
      }),
    });

    await addVendorContact('v-1', { name: 'Ravi', phone: '+91 9800000000' });
    expect(mockRequest).toHaveBeenCalledWith('/vendors/v-1/contacts', {
      method: 'POST',
      body: JSON.stringify({ name: 'Ravi', phone: '+91 9800000000' }),
    });

    await addVendorDocument('v-1', { fileId: 'file-1', documentTypeId: 'dt-1' });
    expect(mockRequest).toHaveBeenCalledWith('/vendors/v-1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileId: 'file-1', documentTypeId: 'dt-1' }),
    });

    await addVendorQuote('v-1', {
      itemId: 'it-1',
      unitPrice: 3049.65,
      gstRateId: 'tr-18',
      leadTimeDays: 5,
    });
    expect(mockRequest).toHaveBeenCalledWith('/vendors/v-1/quotes', {
      method: 'POST',
      body: JSON.stringify({
        itemId: 'it-1',
        unitPrice: '3049.65',
        gstRateId: 'tr-18',
        leadTimeDays: '5',
      }),
    });

    await compareQuotes({ itemIds: ['it-1', 'it-2'], vendorIds: ['v-1'] });
    expect(mockRequest).toHaveBeenCalledWith('/quote-comparisons', {
      method: 'POST',
      body: JSON.stringify({ itemIds: ['it-1', 'it-2'], vendorIds: ['v-1'] }),
    });

    await createPurchaseOrder({
      vendorId: 'v-1',
      lines: [{ itemId: 'it-1', vendorQuoteId: 'q-1', quantity: 2, unitPrice: 3049.65 }],
    });
    expect(mockRequest).toHaveBeenCalledWith('/purchase-orders', {
      method: 'POST',
      body: JSON.stringify({
        vendorId: 'v-1',
        lines: [{ itemId: 'it-1', vendorQuoteId: 'q-1', quantity: 2, unitPrice: 3049.65 }],
      }),
    });

    await ratePurchaseOrder('po-1', 5, 'On-time delivery');
    expect(mockRequest).toHaveBeenCalledWith('/purchase-orders/po-1/ratings', {
      method: 'POST',
      body: JSON.stringify({ rating: 5, notes: 'On-time delivery' }),
    });
  });

  it('uploads files with FormData and computes landed GST pricing accurately', async () => {
    await uploadUploadedFile({
      uri: 'file:///tmp/quote.jpg',
      name: 'quote.jpg',
      mimeType: 'image/jpeg',
      purpose: 'quote',
      entityType: 'vendors',
      entityId: 'v-1',
    });
    expect(mockRequest).toHaveBeenCalledWith(
      '/files',
      expect.objectContaining({
        method: 'POST',
      }),
    );

    // When expo-file-system File.bytes() is available, buildUploadFormData reads real bytes instead of `{ uri }`
    jest.doMock('expo-file-system', () => ({
      File: class MockFile {
        async bytes() {
          return new Uint8Array([1, 2, 3, 4]);
        }
      },
    }));
    jest.resetModules();
    const { buildUploadFormData } = await import('../src/services/files');
    const fd = await buildUploadFormData({
      uri: 'file:///cache/20412.jpg',
      name: '20412.jpg',
      mimeType: 'image/jpg',
      purpose: 'vendor-document',
      entityType: 'vendors',
      entityId: 'v-1',
    });
    const part = fd.get('file') as unknown as {
      name?: string;
      type?: string;
      arrayBuffer?: () => Promise<ArrayBuffer>;
      bytes?: () => Promise<Uint8Array>;
    };
    expect(part.name).toBe('20412.jpg');
    expect(part.type).toBe('image/jpeg');
    const raw = part.bytes ? await part.bytes() : new Uint8Array(await part.arrayBuffer!());
    expect(raw).toEqual(new Uint8Array([1, 2, 3, 4]));
    jest.dontMock('expo-file-system');
    jest.resetModules();

    const landed = landedUnitPrice(
      { id: 'q1', vendorId: 'v1', itemId: 'i1', unitPrice: 1000, gstRateId: 't18', version: 1 },
      [{ id: 't18', code: 'GST18', name: '18% GST', percent: 18 }],
    );
    expect(landed).toBeCloseTo(1180, 2);
  });

  it('skips unauthorized lookup routes in getProcurementLookups', async () => {
    await getProcurementLookups([], 'MEMBER');
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('inventory & items service', () => {
  beforeEach(() => {
    mockRequest.mockReset();
    mockRequest.mockResolvedValue({ data: [] });
  });

  it('paginates listAllItems cleanly across multiple pages', async () => {
    mockRequest
      .mockResolvedValueOnce({
        data: [{ id: 'i1', name: 'Burner', categoryId: 'c1', subcategoryId: 's1', unitId: 'u1', purchaseCost: 100, version: 1 }],
        meta: { page: 1, pageSize: 200, total: 201, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [{ id: 'i2', name: 'Filter', categoryId: 'c1', subcategoryId: 's1', unitId: 'u1', purchaseCost: 200, version: 1 }],
        meta: { page: 2, pageSize: 200, total: 201, totalPages: 2 },
      });

    const items = await listAllItems();
    expect(items).toHaveLength(2);
    expect(mockRequest).toHaveBeenNthCalledWith(1, '/items?page=1&pageSize=200', { signal: undefined });
    expect(mockRequest).toHaveBeenNthCalledWith(2, '/items?page=2&pageSize=200', { signal: undefined });
  });

  it('handles item requests, approvals, and rejections', async () => {
    await createItemRequest({
      name: 'New Regulator',
      categoryId: 'cat-1',
      subcategoryId: 'sub-1',
      unitId: 'u-1',
      purchaseCost: 4200,
      serialTracked: true,
    });
    expect(mockRequest).toHaveBeenCalledWith('/item-requests', {
      method: 'POST',
      body: JSON.stringify({
        name: 'New Regulator',
        categoryId: 'cat-1',
        subcategoryId: 'sub-1',
        unitId: 'u-1',
        purchaseCost: '4200',
        serialTracked: true,
      }),
    });

    await rejectItemRequest('req-1', 'Duplicate SKU', 1);
    expect(mockRequest).toHaveBeenCalledWith('/item-requests/req-1/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Duplicate SKU', version: 1 }),
    });
  });

  it('handles stock, serials, reorder levels, material requests, receipts, transfers, dispatch, and POD', async () => {
    await getInventoryStock({ warehouseId: 'wh-1', lowStockOnly: true });
    expect(mockRequest).toHaveBeenCalledWith('/inventory/stock?warehouseId=wh-1&lowStockOnly=true', { signal: undefined });

    await getInventorySerials({ warehouseId: 'wh-1', serialNumber: 'VR150' });
    expect(mockRequest).toHaveBeenCalledWith('/inventory/serials?warehouseId=wh-1&serialNumber=VR150', { signal: undefined });

    await upsertInventoryReorderLevel({ warehouseId: 'wh-1', itemId: 'it-1', minimumQuantity: 5, version: 1 });
    expect(mockRequest).toHaveBeenCalledWith('/inventory/reorder-levels', {
      method: 'PUT',
      body: JSON.stringify({ warehouseId: 'wh-1', itemId: 'it-1', minimumQuantity: '5', version: 1 }),
    });

    await createMaterialRequest({
      warehouseId: 'wh-1',
      leadId: 'lead-1',
      purpose: 'Installation at site',
      lines: [{ itemId: 'it-1', quantity: 2 }],
    });
    expect(mockRequest).toHaveBeenCalledWith('/inventory/material-requests', {
      method: 'POST',
      body: JSON.stringify({
        warehouseId: 'wh-1',
        leadId: 'lead-1',
        purpose: 'Installation at site',
        lines: [{ itemId: 'it-1', quantity: '2' }],
      }),
    });

    await createGoodsReceipt({
      warehouseId: 'wh-1',
      vendorId: 'v-1',
      receivedDate: '2026-12-16',
      lines: [{ itemId: 'it-1', quantity: 4, unitCost: 1250 }],
    });
    expect(mockRequest).toHaveBeenCalledWith('/inventory/receipts', {
      method: 'POST',
      body: JSON.stringify({
        warehouseId: 'wh-1',
        vendorId: 'v-1',
        receivedDate: '2026-12-16',
        lines: [{ itemId: 'it-1', quantity: '4', unitCost: '1250' }],
      }),
    });

    await createStockTransfer({
      sourceWarehouseId: 'wh-1',
      destinationWarehouseId: 'wh-2',
      lines: [{ itemId: 'it-1', quantity: 1 }],
    });
    expect(mockRequest).toHaveBeenCalledWith('/inventory/transfers', {
      method: 'POST',
      body: JSON.stringify({
        sourceWarehouseId: 'wh-1',
        destinationWarehouseId: 'wh-2',
        lines: [{ itemId: 'it-1', quantity: '1' }],
      }),
    });

    await approveInventoryMovement('mov-1', 1);
    expect(mockRequest).toHaveBeenCalledWith('/inventory/movements/mov-1/approve', {
      method: 'POST',
      body: JSON.stringify({ version: 1 }),
    });

    await rejectInventoryMovement('mov-1', 'Shortage', 1);
    expect(mockRequest).toHaveBeenCalledWith('/inventory/movements/mov-1/reject', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Shortage', version: 1 }),
    });

    await dispatchInventoryMovement('mov-1', {
      vehicleNumber: 'TS08UB4417',
      driverName: 'Srinivas',
      serialSelections: { '0': ['VR150'] },
      version: 2,
    });
    expect(mockRequest).toHaveBeenCalledWith('/inventory/movements/mov-1/dispatch', {
      method: 'POST',
      body: JSON.stringify({
        vehicleNumber: 'TS08UB4417',
        driverName: 'Srinivas',
        serialSelections: { '0': ['VR150'] },
        version: 2,
      }),
    });

    await deliverInventoryMovement('mov-1', {
      receiverName: 'Kiran',
      photoFileId: 'file-pod-1',
      latitude: 17.4239,
      longitude: 78.4738,
      version: 3,
    });
    expect(mockRequest).toHaveBeenCalledWith('/inventory/movements/mov-1/deliver', {
      method: 'POST',
      body: JSON.stringify({
        receiverName: 'Kiran',
        photoFileId: 'file-pod-1',
        latitude: '17.4239',
        longitude: '78.4738',
        version: 3,
      }),
    });
  });

  it('respects module permissions in getInventoryLookups', async () => {
    await getInventoryLookups([], 'MEMBER');
    expect(mockRequest).not.toHaveBeenCalled();
  });
});
