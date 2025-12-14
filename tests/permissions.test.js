import { jest } from '@jest/globals';
import { mockFirestore, mockAuth, mockStorage, resetMocks } from './mocks/firebaseMock.js';

// Mock the config module to return our mocks
jest.unstable_mockModule('../src/config/firebase.js', () => ({
  db: mockFirestore,
  auth: mockAuth,
  storage: mockStorage,
  default: {},
}));

const { PermissionResolver } = await import('../src/utils/permissions.js');

describe('PermissionResolver', () => {
  beforeEach(() => {
    resetMocks();
  });

  describe('checkStorageLimit', () => {
    it('should calculate remaining storage correctly', async () => {
      const eventId = 'event-1';
      const pricingPlanId = 'plan-1';

      // Mock event data
      mockFirestore.collection.mockReturnValue(mockFirestore);
      mockFirestore.doc.mockImplementation((id) => {
        if (id === eventId) {
          return {
            get: jest.fn().mockResolvedValue({
              exists: true,
              data: () => ({ pricingPlanId })
            })
          };
        } else if (id === pricingPlanId) {
          return {
            get: jest.fn().mockResolvedValue({
              exists: true,
              data: () => ({ storageLimitGB: 10 })
            })
          };
        }
        return { get: jest.fn().mockResolvedValue({ exists: false }) };
      });

      // Mock media query
      const mockMediaDocs = [
        { data: () => ({ sizeBytes: 1024 * 1024 * 1024 }) }, // 1GB
        { data: () => ({ sizeBytes: 2 * 1024 * 1024 * 1024 }) } // 2GB
      ];

      mockFirestore.where.mockReturnValue(mockFirestore);
      mockFirestore.get.mockResolvedValue({
        forEach: (cb) => mockMediaDocs.forEach(cb)
      });

      const result = await PermissionResolver.checkStorageLimit(eventId);

      expect(result.allowed).toBe(true);
      expect(result.limitGB).toBe(10);
      expect(result.usedGB).toBe(3);
      expect(result.remainingGB).toBe(7);
    });

    it('should deny if storage limit exceeded', async () => {
      const eventId = 'event-2';
      const pricingPlanId = 'plan-1';

      // Mock event data
      mockFirestore.collection.mockReturnValue(mockFirestore);
      mockFirestore.doc.mockImplementation((id) => {
        if (id === eventId) {
          return {
            get: jest.fn().mockResolvedValue({
              exists: true,
              data: () => ({ pricingPlanId })
            })
          };
        } else if (id === pricingPlanId) {
          return {
            get: jest.fn().mockResolvedValue({
              exists: true,
              data: () => ({ storageLimitGB: 1 })
            })
          };
        }
        return { get: jest.fn().mockResolvedValue({ exists: false }) };
      });

      // Mock media query - 2GB used
      const mockMediaDocs = [
        { data: () => ({ sizeBytes: 2 * 1024 * 1024 * 1024 }) }
      ];

      mockFirestore.where.mockReturnValue(mockFirestore);
      mockFirestore.get.mockResolvedValue({
        forEach: (cb) => mockMediaDocs.forEach(cb)
      });

      const result = await PermissionResolver.checkStorageLimit(eventId);

      expect(result.allowed).toBe(false);
      expect(result.remainingGB).toBe(0);
    });
  });
});
