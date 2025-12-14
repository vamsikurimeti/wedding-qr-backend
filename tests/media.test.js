import { jest } from '@jest/globals';
import request from 'supertest';
import { mockAuth, mockFirestore, mockStorage, resetMocks } from './mocks/firebaseMock.js';
import { v4 as uuidv4 } from 'uuid';

// Mock the config module to return our mocks
jest.unstable_mockModule('../src/config/firebase.js', () => ({
  db: mockFirestore,
  auth: mockAuth,
  storage: mockStorage,
  default: {},
}));

const app = (await import('../src/server.js')).default;

describe('Media Upload Flow', () => {
  beforeEach(() => {
    resetMocks();
  });

  const validGuestToken = 'guest-session-token';
  const eventId = 'event-123';
  const qrId = 'qr-123';

  // Setup common mocks for a valid guest session
  const setupGuestSession = (permissions = {}) => {
    mockFirestore.collection.mockReturnValue(mockFirestore);
    mockFirestore.doc.mockImplementation((id) => {
      if (id === validGuestToken) {
        return {
          get: jest.fn().mockResolvedValue({
            exists: true,
            data: () => ({
              qrId,
              eventId,
              name: 'Test Guest',
              isActive: true,
              permissions: {
                canUpload: true,
                ...permissions
              }
            })
          })
        };
      }
      if (id === qrId) {
        return {
          get: jest.fn().mockResolvedValue({
            exists: true,
            data: () => ({ isActive: true, canUpload: true })
          })
        };
      }
      if (id === eventId) {
        return {
          get: jest.fn().mockResolvedValue({
            exists: true,
            data: () => ({ pricingPlanId: 'plan-1' })
          })
        };
      }
      if (id === 'plan-1') {
        return {
          get: jest.fn().mockResolvedValue({
            exists: true,
            data: () => ({ storageLimitGB: 10 })
          })
        };
      }
      return { get: jest.fn().mockResolvedValue({ exists: false }) };
    });
  };

  describe('POST /api/guests/media/upload-request', () => {
    it('should return signed URL for valid request', async () => {
      setupGuestSession();

      const res = await request(app)
        .post('/api/guests/media/upload-request')
        .set('Authorization', `Bearer ${validGuestToken}`)
        .send({
          fileName: 'test-image.jpg',
          fileType: 'image/jpeg',
          fileSize: 1024 * 1024 // 1MB
        });

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('uploadUrl');
      expect(res.body).toHaveProperty('filePath');
      expect(res.body).toHaveProperty('storageFileName');

      // Verify storage mock was called
      expect(mockStorage.getSignedUrl).toHaveBeenCalled();
    });

    it('should enforce storage limits', async () => {
      setupGuestSession();

      // Mock storage limit check to fail
      // We need to override the generic mock for this specific test case
      // Or we can rely on the fact that we mocked the DB to return plan-1 with 10GB
      // Let's assume usage is already high
      const mockMediaDocs = [
        { data: () => ({ sizeBytes: 10 * 1024 * 1024 * 1024 }) } // 10GB used
      ];

      mockFirestore.where.mockReturnValue(mockFirestore);
      mockFirestore.get.mockResolvedValue({
        forEach: (cb) => mockMediaDocs.forEach(cb)
      });

      const res = await request(app)
        .post('/api/guests/media/upload-request')
        .set('Authorization', `Bearer ${validGuestToken}`)
        .send({
          fileName: 'test-image.jpg',
          fileType: 'image/jpeg',
          fileSize: 1024 * 1024 // 1MB
        });

      expect(res.status).toBe(403);
      expect(res.body.error).toContain('Storage limit');
    });
  });

  describe('POST /api/guests/media/upload-complete', () => {
    it('should create media record', async () => {
      setupGuestSession();

      const res = await request(app)
        .post('/api/guests/media/upload-complete')
        .set('Authorization', `Bearer ${validGuestToken}`)
        .send({
          fileName: 'test-image.jpg',
          fileType: 'image/jpeg',
          fileSize: 1024 * 1024,
          filePath: `events/${eventId}/media/some-uuid.jpg`,
          storageFileName: 'some-uuid.jpg'
        });

      expect(res.status).toBe(201);
      expect(res.body).toHaveProperty('mediaId');

      // Verify Firestore add was called
      expect(mockFirestore.add).toHaveBeenCalledWith(expect.objectContaining({
        eventId,
        fileName: 'some-uuid.jpg',
        filePath: `events/${eventId}/media/some-uuid.jpg`,
        sizeBytes: 1024 * 1024
      }));
    });
  });
});
