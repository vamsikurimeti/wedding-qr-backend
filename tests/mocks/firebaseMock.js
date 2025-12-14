import { jest } from '@jest/globals';

// Mock Firebase Admin SDK
const mockFirestore = {
  collection: jest.fn().mockReturnThis(),
  doc: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  limit: jest.fn().mockReturnThis(),
  offset: jest.fn().mockReturnThis(),
  get: jest.fn(),
  add: jest.fn(),
  set: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

const mockAuth = {
  verifyIdToken: jest.fn(),
  getUser: jest.fn(),
};

const mockStorage = {
  bucket: jest.fn(),
  file: jest.fn(),
  getSignedUrl: jest.fn(),
  delete: jest.fn(),
};

// Reset mocks between tests
export const resetMocks = () => {
  jest.clearAllMocks();

  // Storage mocks - Explicitly return mockStorage to avoid 'this' context issues
  mockStorage.bucket.mockReturnValue(mockStorage);
  mockStorage.file.mockReturnValue(mockStorage);
  mockStorage.getSignedUrl.mockResolvedValue(['https://storage.googleapis.com/mock-url']);
  mockStorage.delete.mockResolvedValue({});

  // Firestore mocks
  mockFirestore.get.mockResolvedValue({
    exists: false,
    data: () => ({}),
    forEach: (cb) => [],
    docs: [],
    size: 0
  });

  mockFirestore.add.mockResolvedValue({ id: 'mock-doc-id' });
  mockFirestore.set.mockResolvedValue({});
  mockFirestore.update.mockResolvedValue({});
  mockFirestore.delete.mockResolvedValue({});

  mockAuth.verifyIdToken.mockResolvedValue({ uid: 'mock-user-id', email: 'test@example.com' });
};

export const admin = {
  initializeApp: jest.fn(),
  credential: {
    cert: jest.fn(),
  },
  firestore: () => mockFirestore,
  auth: () => mockAuth,
  storage: () => mockStorage,
};

export { mockFirestore, mockAuth, mockStorage };
