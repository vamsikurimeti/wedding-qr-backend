import { jest } from '@jest/globals';
import request from 'supertest';
import { mockAuth, mockFirestore, mockStorage, resetMocks } from './mocks/firebaseMock.js';

// Mock the config module to return our mocks
jest.unstable_mockModule('../src/config/firebase.js', () => ({
  db: mockFirestore,
  auth: mockAuth,
  storage: mockStorage,
  default: {},
}));

const app = (await import('../src/server.js')).default;

describe('Authentication', () => {
  beforeEach(() => {
    resetMocks();
  });

  describe('Admin Auth', () => {
    it('should allow access with valid token', async () => {
      // Mock auth verification
      mockAuth.verifyIdToken.mockResolvedValue({
        uid: 'user-123',
        email: 'admin@example.com'
      });

      // Mock user fetching from Firestore
      mockFirestore.collection.mockReturnValue(mockFirestore);
      mockFirestore.doc.mockReturnValue({
        get: jest.fn().mockResolvedValue({
          exists: true,
          data: () => ({
            uid: 'user-123',
            email: 'admin@example.com',
            role: 'platform_admin',
            isActive: true
          })
        })
      });

      // Platform admin can list all events (this route requires platform_admin or higher)
      // Actually /api/events requires authenticated user, but filtered by role.
      // /api/super-admin/users requires super_admin

      const res = await request(app)
        .get('/api/events')
        .set('Authorization', 'Bearer valid-token');

      expect(res.status).not.toBe(401);
      expect(res.status).not.toBe(403);
    });

    it('should reject invalid token', async () => {
      mockAuth.verifyIdToken.mockRejectedValue(new Error('Invalid token'));

      const res = await request(app)
        .get('/api/events')
        .set('Authorization', 'Bearer invalid-token');

      expect(res.status).toBe(401);
    });
  });
});
