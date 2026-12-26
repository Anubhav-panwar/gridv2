const mockRequest = jest.fn();
const mockDownloadAuthenticatedFile = jest.fn();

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
    API_BASE: 'https://gridv2api.clearenergy.ai/api/v1',
    getBearerTokenSync: () => null,
    request: (...args: unknown[]) => mockRequest(...args),
  };
});

jest.mock('../src/lib/exportTables', () => ({
  downloadAuthenticatedFile: (...args: unknown[]) => mockDownloadAuthenticatedFile(...args),
}));

import { ApiError } from '../src/lib/api';
import {
  analyzeRouteContinuity,
  attendanceCheckIn,
  attendanceCheckOut,
  buildFieldCheckinsModel,
  buildFieldDayReportTables,
  buildPerformanceExportTables,
  createLatLngProjector,
  DEFAULT_FIELD_POLICY,
  evaluateGeofence,
  exportFieldReportViaServer,
  getEmployeeAttendanceHistory,
  getEmployeeRoute,
  getEmployeeRouteFull,
  getFieldDayReport,
  getFieldPerformance,
  getFieldPolicy,
  getFieldReferenceLookups,
  getLiveFieldLocations,
  getTrackingLive,
  getVisit,
  haversineDistanceMetres,
  listAttendance,
  listVisits,
  mapFieldSummaryToReps,
  mergeLiveTrackingPoints,
  recentIsoDays,
  recordVisitOutcome,
  requestAttendanceRegularisation,
  uploadLocationBatch,
  visitCheckIn,
  visitCheckOut,
  type FieldSummaryRow,
} from '../src/services/fieldActivity';
import { resolveTrackingSocketWsUrl } from '../src/field-activity/liveSocket';

describe('fieldActivity service', () => {
  beforeEach(() => {
    mockRequest.mockReset();
    mockRequest.mockResolvedValue({ data: [] });
  });

  it('calls /visits and /visits/:id with expected query formatting', async () => {
    await listVisits({ employeeId: 'emp-1', fromDate: '2026-12-10', toDate: '2026-12-16', page: 2, pageSize: 50 });
    expect(mockRequest).toHaveBeenCalledWith(
      '/visits?page=2&pageSize=50&employeeId=emp-1&fromDate=2026-12-10&toDate=2026-12-16',
      { signal: undefined },
    );

    await getVisit('visit/1');
    expect(mockRequest).toHaveBeenCalledWith('/visits/visit%2F1', { signal: undefined });
  });

  it('sends strict visit check-in, outcome, and check-out payloads', async () => {
    await visitCheckIn({
      leadId: 'lead-1',
      latitude: 17.385044123,
      longitude: 78.486671987,
      accuracyMetres: 12.6,
      outsideRadiusReason: '  Gate check  ',
    });

    expect(mockRequest).toHaveBeenCalledWith('/visits/check-in', {
      method: 'POST',
      body: JSON.stringify({
        leadId: 'lead-1',
        latitude: 17.385044,
        longitude: 78.486672,
        accuracyMetres: 13,
        outsideRadiusReason: 'Gate check',
      }),
    });

    await recordVisitOutcome('v1', {
      outcomeId: 'out-1',
      objectiveResult: 'Completed demo',
      nextStepTypeId: 'ns-1',
      followUpDate: '2026-12-20',
      notes: '  Ready for quote  ',
      version: 1,
    });

    expect(mockRequest).toHaveBeenCalledWith('/visits/v1/outcome', {
      method: 'PATCH',
      body: JSON.stringify({
        outcomeId: 'out-1',
        objectiveResult: 'Completed demo',
        nextStepTypeId: 'ns-1',
        followUpDate: '2026-12-20',
        notes: 'Ready for quote',
        version: 1,
      }),
    });

    // Without GPS coordinates, enforces locationUnavailableReason
    await visitCheckOut('v1', { version: 2 });
    expect(mockRequest).toHaveBeenCalledWith('/visits/v1/check-out', {
      method: 'POST',
      body: JSON.stringify({
        locationUnavailableReason: 'GPS unavailable on check-out',
        version: 2,
      }),
    });
  });

  it('calls /field/live, /field/routes/:employeeId, /field/day-report, /field/performance, and /field/location-batches strictly', async () => {
    await getLiveFieldLocations({ officeId: 'off-1' });
    expect(mockRequest).toHaveBeenCalledWith('/field/live?officeId=off-1', { signal: undefined });

    await getEmployeeRoute('emp-1', '2026-12-16', '2026-12-16');
    expect(mockRequest).toHaveBeenCalledWith(
      '/field/routes/emp-1?fromDate=2026-12-16&toDate=2026-12-16&page=1&pageSize=200',
      { signal: undefined },
    );

    await getFieldDayReport({ date: '2026-12-16', officeId: 'off-1' });
    expect(mockRequest).toHaveBeenCalledWith('/field/day-report?date=2026-12-16&officeId=off-1', { signal: undefined });

    await getFieldPerformance({ fromDate: '2026-12-10', toDate: '2026-12-16' });
    expect(mockRequest).toHaveBeenCalledWith(
      '/field/performance?fromDate=2026-12-10&toDate=2026-12-16',
      { signal: undefined },
    );

    await uploadLocationBatch({
      deviceId: 'android',
      points: [
        {
          timestamp: '2026-12-16T06:30:00.000Z',
          latitude: 17.42,
          longitude: 78.45,
          accuracyMetres: 10,
          speedMetresPerSecond: 4.5,
          visitId: 'v-1',
        },
      ],
    });
    expect(mockRequest).toHaveBeenCalledWith('/field/location-batches', {
      method: 'POST',
      body: JSON.stringify({
        points: [
          {
            timestamp: '2026-12-16T06:30:00.000Z',
            latitude: 17.42,
            longitude: 78.45,
            accuracyMetres: 10,
            speedMetresPerSecond: 4.5,
            visitId: 'v-1',
          },
        ],
        deviceId: 'android',
      }),
    });
  });

  it('guards /settings/field-policy to ADMIN only and falls back safely', async () => {
    const memberPolicy = await getFieldPolicy('MEMBER');
    expect(memberPolicy.data).toEqual(DEFAULT_FIELD_POLICY);
    expect(mockRequest).not.toHaveBeenCalled();

    mockRequest.mockResolvedValueOnce({
      data: {
        siteRadiusMetres: 150,
        unplannedStopMinutes: 15,
        stopNotificationMinutes: 10,
        missingSignalMinutes: 25,
        locationIntervalMinutes: 5,
      },
    });
    const adminPolicy = await getFieldPolicy('ADMIN');
    expect(adminPolicy.data.siteRadiusMetres).toBe(150);
    expect(mockRequest).toHaveBeenCalledWith('/settings/field-policy', { signal: undefined });

    mockRequest.mockRejectedValueOnce(new ApiError('Forbidden', 403));
    const fallbackPolicy = await getFieldPolicy('ADMIN');
    expect(fallbackPolicy.data).toEqual(DEFAULT_FIELD_POLICY);
  });

  it('formats /attendance endpoints and regularisations strictly', async () => {
    await listAttendance({ date: '2026-12-16', officeId: 'off-1' });
    expect(mockRequest).toHaveBeenCalledWith('/attendance?date=2026-12-16&officeId=off-1', { signal: undefined });

    await attendanceCheckIn({ officeId: 'off-1' });
    expect(mockRequest).toHaveBeenCalledWith('/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({
        officeId: 'off-1',
        locationUnavailableReason: 'GPS unavailable on device',
      }),
    });

    await attendanceCheckOut({ latitude: 17.4, longitude: 78.4, accuracyMetres: 14.2 });
    expect(mockRequest).toHaveBeenCalledWith('/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify({
        latitude: 17.4,
        longitude: 78.4,
        accuracyMetres: 14,
      }),
    });

    await requestAttendanceRegularisation({
      employeeId: 'emp-2',
      date: '2026-12-16',
      checkInAt: '2026-12-16T09:30:00+05:30',
      reason: ' Network outage ',
    });
    expect(mockRequest).toHaveBeenCalledWith('/attendance/regularisations', {
      method: 'POST',
      body: JSON.stringify({
        employeeId: 'emp-2',
        date: '2026-12-16',
        checkInAt: '2026-12-16T09:30:00+05:30',
        reason: 'Network outage',
      }),
    });

    await getEmployeeAttendanceHistory('emp-2', '2026-12-10', '2026-12-16');
    expect(mockRequest).toHaveBeenCalledWith(
      '/employees/emp-2/attendance?fromDate=2026-12-10&toDate=2026-12-16',
      { signal: undefined },
    );
  });

  it('skips unauthorized lookup routes in getFieldReferenceLookups', async () => {
    await getFieldReferenceLookups([], 'MEMBER');
    expect(mockRequest).not.toHaveBeenCalled();

    const todayOnly = await getFieldReferenceLookups(
      [{ moduleCode: 'today', actions: ['read'], scope: 'own' }],
      'MEMBER',
    );
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest).toHaveBeenCalledWith('/today', { signal: undefined });
    expect(todayOnly.policy).toEqual(DEFAULT_FIELD_POLICY);
  });

  it('projects GPS coordinates inside TeamRouteMapCanvas viewport bounds', () => {
    const project = createLatLngProjector([
      { lat: 17.35, lng: 78.42 },
      { lat: 17.49, lng: 78.55 },
    ]);
    const [x1, y1] = project(17.35, 78.42);
    const [x2, y2] = project(17.49, 78.55);
    expect(x1).toBeGreaterThanOrEqual(148);
    expect(x2).toBeLessThanOrEqual(852);
    expect(y2).toBeLessThan(y1); // further north -> lower SVG Y
    expect(y2).toBeGreaterThanOrEqual(72);
    expect(y1).toBeLessThanOrEqual(556);
  });

  it('maps FieldSummaryRow rows to V101 reps, flags, timeline, and export tables', () => {
    const summaryRows: FieldSummaryRow[] = [
      {
        employeeId: 'emp-1',
        name: 'Vikram Rao',
        managerId: null,
        managerName: null,
        fromDate: '2026-12-16',
        toDate: '2026-12-16',
        attendance: {
          employeeId: 'emp-1',
          date: '2026-12-16',
          status: 'late',
          lateMinutes: 14,
          checkInAt: '2026-12-16T04:14:00.000Z',
          checkOutAt: null,
        },
        visits: 1,
        completedVisits: 0,
        insideRadius: 1,
        minutesAtCustomers: 45,
        recordedDistanceKm: 18.4,
        distanceMethod: 'Haversine',
        unplannedStops: [
          {
            from: '2026-12-16T05:00:00.000Z',
            to: '2026-12-16T05:18:00.000Z',
            minutes: 18,
            latitude: 17.42,
            longitude: 78.48,
          },
        ],
        signalAgeMinutes: 4,
        missingSignal: false,
        points: [
          {
            id: 'pt-1',
            employeeId: 'emp-1',
            timestamp: '2026-12-16T04:20:00.000Z',
            latitude: 17.39,
            longitude: 78.44,
          },
        ],
        visitRecords: [
          {
            id: 'vis-1',
            leadId: 'lead-1',
            employeeId: 'emp-1',
            checkInAt: '2026-12-16T05:30:00.000Z',
            checkOutAt: null,
            status: 'active',
            latitude: 17.44,
            longitude: 78.51,
            distanceMetres: 42,
            insideRadius: true,
            version: 1,
          },
        ],
      },
      {
        employeeId: 'emp-2',
        name: 'Naresh Kumar',
        managerId: null,
        managerName: null,
        fromDate: '2026-12-16',
        toDate: '2026-12-16',
        attendance: {
          employeeId: 'emp-2',
          date: '2026-12-16',
          status: 'absent',
          checkInAt: null,
          checkOutAt: null,
        },
        visits: 0,
        completedVisits: 0,
        insideRadius: 0,
        minutesAtCustomers: 0,
        recordedDistanceKm: 0,
        distanceMethod: 'Haversine',
        unplannedStops: [],
        signalAgeMinutes: null,
        missingSignal: false,
        points: [],
        visitRecords: [],
      },
    ];

    const leadsById = new Map([
      [
        'lead-1',
        {
          id: 'lead-1',
          companyName: 'Deccan Forgings Pvt Ltd',
          city: 'Hyderabad',
        },
      ],
    ]);

    const mapped = mapFieldSummaryToReps({
      rows: summaryRows,
      employees: [{ id: 'emp-1', fullName: 'Vikram Rao', officeId: 'off-1' }],
      offices: [{ id: 'off-1', name: 'Hyderabad HQ', latitude: 17.38, longitude: 78.43 }],
      leadsById,
      nowMs: Date.parse('2026-12-16T06:15:00.000Z'),
    });

    expect(mapped).toHaveLength(2);
    const vikram = mapped[0];
    expect(vikram.st).toBe('visit');
    expect(vikram.activeVisit?.id).toBe('vis-1');
    expect(vikram.where).toContain('Deccan Forgings');
    expect(vikram.dist).toBe('18.4 km');
    expect(vikram.stops.some(s => s.idle)).toBe(true);
    expect(vikram.attentionReasons).toEqual(expect.arrayContaining(['14m late', 'Unplanned stop 18m']));

    const naresh = mapped[1];
    expect(naresh.st).toBe('off');
    expect(naresh.attendanceBadge).toBe('Absent');
    expect(naresh.needsAttention).toBe(true);
    expect(naresh.attentionReasons).toContain('Missed check-in');

    const tables = buildFieldDayReportTables({ date: '2026-12-16', reps: mapped, leadsById });
    expect(tables).toHaveLength(2);
    expect(tables[0].rows[0][0]).toBe('Vikram Rao');
    expect(tables[1].rows[0][1]).toBe('Deccan Forgings Pvt Ltd');

    const perfTables = buildPerformanceExportTables({ label: 'Today', reps: mapped });
    expect(perfTables[0].rows).toHaveLength(2);

    const days = recentIsoDays('2026-12-16', 7);
    expect(days).toHaveLength(7);
    expect(days[6].iso).toBe('2026-12-16');
    expect(days[6].label).toBe('Today');
  });

  it('evaluates 200 m geofence radius and 15-minute route continuity gaps accurately', () => {
    // Hyderabad point vs ~110 m away vs ~550 m away
    const near = evaluateGeofence({
      userLat: 17.3860,
      userLng: 78.4867,
      targetLat: 17.3850,
      targetLng: 78.4867,
      radiusMetres: 200,
    });
    expect(near).not.toBeNull();
    expect(near!.insideRadius).toBe(true);
    expect(near!.distanceMetres).toBeGreaterThan(80);
    expect(near!.distanceMetres).toBeLessThan(150);

    const far = evaluateGeofence({
      userLat: 17.3905,
      userLng: 78.4867,
      targetLat: 17.3850,
      targetLng: 78.4867,
      radiusMetres: 200,
    });
    expect(far!.insideRadius).toBe(false);
    expect(far!.distanceMetres).toBeGreaterThan(500);
    expect(haversineDistanceMetres(17.385, 78.4867, 17.385, 78.4867)).toBe(0);

    // Continuous 5-minute pings across half day pass <= 15m limit
    const pass = analyzeRouteContinuity({
      windowStartIso: '2026-12-24T04:00:00.000Z',
      windowEndIso: '2026-12-24T04:25:00.000Z',
      points: [
        { timestamp: '2026-12-24T04:05:00.000Z' },
        { timestamp: '2026-12-24T04:12:00.000Z' },
        { timestamp: '2026-12-24T04:20:00.000Z' },
      ],
      maxGapMinutes: 15,
    });
    expect(pass.passesContinuity).toBe(true);
    expect(pass.maxGapMinutes).toBe(8);
    expect(pass.gapsOverLimit).toHaveLength(0);

    // 22-minute gap fails <= 15m continuity threshold
    const fail = analyzeRouteContinuity({
      points: [
        { timestamp: '2026-12-24T04:00:00.000Z' },
        { timestamp: '2026-12-24T04:22:00.000Z' },
      ],
      maxGapMinutes: 15,
    });
    expect(fail.passesContinuity).toBe(false);
    expect(fail.maxGapMinutes).toBe(22);
    expect(fail.gapsOverLimit).toHaveLength(1);
  });

  it('merges /field/live, /tracking/live, and socket updates keeping freshest coordinates', () => {
    const merged = mergeLiveTrackingPoints({
      fieldLive: [
        {
          id: 'fl-1',
          employeeId: 'emp-1',
          latitude: 17.38,
          longitude: 78.48,
          timestamp: '2026-12-26T04:00:00.000Z',
        },
      ],
      trackingLive: [
        {
          employeeId: 'emp-1',
          latitude: 17.39,
          longitude: 78.49,
          capturedAt: '2026-12-26T04:05:00.000Z',
          speedMetresPerSecond: 3.2,
          status: 'live',
        },
        {
          employeeId: 'emp-2',
          latitude: 17.41,
          longitude: 78.51,
          capturedAt: '2026-12-26T04:02:00.000Z',
          speedMetresPerSecond: 0,
          status: 'stationary',
        },
      ],
      socketUpdates: {
        'emp-2': {
          id: 'ws-2',
          employeeId: 'emp-2',
          latitude: 17.415,
          longitude: 78.515,
          timestamp: '2026-12-26T04:06:00.000Z',
          capturedAt: '2026-12-26T04:06:00.000Z',
          speedMetresPerSecond: 4.5,
          trackingStatus: 'live',
        },
      },
    });

    expect(merged).toHaveLength(2);
    const e1 = merged.find(p => p.employeeId === 'emp-1')!;
    const e2 = merged.find(p => p.employeeId === 'emp-2')!;
    expect(e1.latitude).toBe(17.39);
    expect(e1.trackingStatus).toBe('live');
    expect(e2.latitude).toBe(17.415);
    expect(e2.trackingStatus).toBe('live');
  });

  it('fetches /tracking/live, /field/routes/:id with travel legs, and exports via /field/export', async () => {
    await getTrackingLive({ officeId: 'off-1' });
    expect(mockRequest).toHaveBeenCalledWith('/tracking/live?officeId=off-1', { signal: undefined });

    mockRequest.mockResolvedValueOnce({
      data: {
        employeeId: 'emp-1',
        employeeName: 'Ravi',
        fromDate: '2026-12-26',
        toDate: '2026-12-26',
        points: [],
        visits: [],
        travel: [
          {
            from: '2026-12-26T04:00:00.000Z',
            to: '2026-12-26T04:22:00.000Z',
            minutes: 22,
            distanceKm: 8.4,
          },
        ],
        stops: [],
        recordedDistanceKm: 8.4,
        totalDurationMinutes: 22,
        travelMinutes: 22,
        distanceMethod: 'Haversine',
      },
    });

    const route = await getEmployeeRouteFull('emp-1', '2026-12-26', '2026-12-26');
    expect(route.travel).toHaveLength(1);
    expect(route.travelMinutes).toBe(22);

    // Chrono timeline preserves morning AM -> afternoon PM order even when formatted 12-hour IST
    const reps = mapFieldSummaryToReps({
      rows: [
        {
          employeeId: 'emp-1',
          name: 'Ravi Kumar',
          managerId: null,
          managerName: null,
          fromDate: '2026-12-26',
          toDate: '2026-12-26',
          attendance: {
            employeeId: 'emp-1',
            date: '2026-12-26',
            status: 'present',
            checkInAt: '2026-12-26T04:00:00.000Z', // 9:30 am IST
            checkOutAt: '2026-12-26T08:00:00.000Z', // 1:30 pm IST
          },
          visits: 0,
          completedVisits: 0,
          insideRadius: 0,
          minutesAtCustomers: 0,
          recordedDistanceKm: 8.4,
          distanceMethod: 'Haversine',
          unplannedStops: [],
          signalAgeMinutes: 2,
          missingSignal: false,
          points: [],
          visitRecords: [],
        },
      ],
      routeOverride: route,
    });

    expect(reps[0].tl[0][1]).toContain('Checked in');
    expect(reps[0].tl[1][1]).toContain('Drive 22 min');
    expect(reps[0].tl[2][1]).toContain('Ended day');
    expect(reps[0].checkedOut).toBe(true);

    const checkins = buildFieldCheckinsModel(reps);
    expect(checkins.checkedOut).toBe(1);
    expect(checkins.inOffice + checkins.inField).toBe(1);

    mockRequest.mockResolvedValueOnce({ data: { resultFileId: 'file-field-1' } });
    mockDownloadAuthenticatedFile.mockResolvedValueOnce('file:///tmp/report.xlsx');
    await exportFieldReportViaServer({
      reportType: 'performance',
      format: 'xlsx',
      fromDate: '2026-12-20',
      toDate: '2026-12-26',
      officeId: 'off-1',
    });
    expect(mockRequest).toHaveBeenLastCalledWith('/field/export', {
      method: 'POST',
      body: JSON.stringify({
        reportType: 'performance',
        format: 'xlsx',
        fromDate: '2026-12-20',
        toDate: '2026-12-26',
        officeId: 'off-1',
      }),
    });
    expect(mockDownloadAuthenticatedFile).toHaveBeenCalledWith(
      'file-field-1',
      'Grid_performance_2026-12-20_to_2026-12-26',
      'xlsx',
      'Field performance',
    );
    expect(resolveTrackingSocketWsUrl()).toContain('/socket.io/?EIO=4&transport=websocket');
  });
});
