# Wedding QR Photo & Video Platform - Backend

Node.js/Express backend for the Wedding QR Photo & Video Platform with Firebase integration.

## Features

- 🔐 Firebase Authentication for admins
- 👥 Role-based access control (Super Admin, Platform Admin, Event Admin, Guest)
- 📸 Media upload/download with Firebase Storage
- 🎫 QR code-based guest sessions
- 💾 Firestore database integration
- 🔒 Server-side permission enforcement
- 📊 Storage limit management
- ✅ Media approval workflow

## Tech Stack

- **Node.js** (ES Modules)
- **Express.js** - Web framework
- **Firebase Admin SDK** - Authentication, Firestore, Storage
- **express-validator** - Request validation
- **uuid** - Session token generation

## Project Structure

```
backend/
├── src/
│   ├── config/
│   │   └── firebase.js          # Firebase Admin SDK initialization
│   ├── middleware/
│   │   ├── auth.js              # Authentication & authorization middleware
│   │   └── errorHandler.js      # Error handling middleware
│   ├── routes/
│   │   ├── superAdmin.js        # Super admin APIs
│   │   ├── events.js            # Event management APIs
│   │   ├── qrs.js               # QR code management APIs
│   │   ├── guests.js            # Guest session APIs
│   │   └── media.js             # Media management APIs
│   ├── utils/
│   │   └── permissions.js       # Permission resolution logic
│   └── server.js                # Express server setup
├── docs/
│   ├── FIRESTORE_SCHEMA.md      # Database schema documentation
│   ├── FIRESTORE_SECURITY_RULES.md  # Security rules examples
│   └── STORAGE_STRUCTURE.md      # Storage folder structure
├── config/
│   └── firebase-service-account.json  # Firebase service account (not in repo)
├── .env                          # Environment variables (not in repo)
├── .env.example                  # Example environment variables
├── package.json
└── README.md
```

## Setup

### Prerequisites

- Node.js 18+ (with ES Modules support)
- Firebase project with:
  - Authentication enabled
  - Firestore database
  - Storage bucket
  - Service account key

### Installation

1. **Install dependencies**:
   ```bash
   cd backend
   npm install
   ```

2. **Configure Firebase**:
   - Go to Firebase Console → Project Settings → Service Accounts
   - Generate a new private key
   - Save it as `config/firebase-service-account.json`

3. **Configure environment variables**:
   ```bash
   cp .env.example .env
   ```
   
   Edit `.env` with your configuration:
   ```env
   PORT=3000
   NODE_ENV=development
   CORS_ORIGIN=http://localhost:4200
   FIREBASE_PROJECT_ID=your-project-id
   FIREBASE_STORAGE_BUCKET=your-project-id.appspot.com
   ```

4. **Set up Firestore indexes**:
   - See `docs/FIRESTORE_SCHEMA.md` for required indexes
   - Create indexes in Firebase Console → Firestore → Indexes

5. **Deploy security rules**:
   - See `docs/FIRESTORE_SECURITY_RULES.md` for rules
   - Deploy to Firebase Console

## Running the Server

### Development

```bash
npm run dev
```

### Production

```bash
npm start
```

Server runs on `http://localhost:3000` by default.

## API Endpoints

### Super Admin APIs

- `GET /api/super-admin/pricing-plans` - Get all pricing plans
- `POST /api/super-admin/pricing-plans` - Create pricing plan
- `PUT /api/super-admin/pricing-plans/:planId` - Update pricing plan
- `DELETE /api/super-admin/pricing-plans/:planId` - Deactivate pricing plan
- `GET /api/super-admin/users` - Get all users
- `PUT /api/super-admin/users/:userId/enable` - Enable user
- `PUT /api/super-admin/users/:userId/disable` - Disable user
- `GET /api/super-admin/platform-usage` - Get platform statistics

### Event Management APIs

- `GET /api/events` - Get all events (filtered by role)
- `GET /api/events/:eventId` - Get specific event
- `POST /api/events` - Create event (platform admin+)
- `PUT /api/events/:eventId` - Update event (event admin+)
- `PUT /api/events/:eventId/admins` - Assign admins (platform admin+)
- `GET /api/events/:eventId/storage-usage` - Get storage usage

### QR Management APIs

- `GET /api/qrs` - Get all QR codes
- `GET /api/qrs/:qrId` - Get specific QR code
- `POST /api/qrs` - Create QR code (event admin+)
- `PUT /api/qrs/:qrId` - Update QR code (event admin+)
- `PUT /api/qrs/:qrId/activate` - Activate QR code
- `PUT /api/qrs/:qrId/deactivate` - Deactivate QR code

### Guest APIs

- `POST /api/guests/session` - Generate guest session token
- `GET /api/guests/session/me` - Get current session info
- `GET /api/guests/media` - Get accessible media
- `POST /api/guests/media/upload-request` - Request upload permission
- `POST /api/guests/media/:mediaId/complete` - Mark upload complete

### Media APIs

- `GET /api/media` - Get media (filtered by permissions)
- `GET /api/media/:mediaId` - Get specific media
- `PUT /api/media/:mediaId/approve` - Approve media (event admin+)
- `PUT /api/media/:mediaId/reject` - Reject media (event admin+)
- `DELETE /api/media/:mediaId` - Delete media (event admin+)
- `GET /api/media/:mediaId/download-url` - Get download URL

## Authentication

### Admin Users

Admin users authenticate using Firebase Auth tokens:

```javascript
// Frontend: Get ID token
const token = await firebase.auth().currentUser.getIdToken();

// API request
fetch('/api/events', {
  headers: {
    'Authorization': `Bearer ${token}`
  }
});
```

### Guest Sessions

Guests generate session tokens via QR code:

```javascript
// Generate session
const response = await fetch('/api/guests/session', {
  method: 'POST',
  body: JSON.stringify({ qrId: 'qr123', name: 'John Doe' })
});
const { sessionToken } = await response.json();

// Use session token
fetch('/api/guests/media', {
  headers: {
    'Authorization': `Bearer ${sessionToken}`
  }
});
```

## Permission System

### Roles

1. **Super Admin**: Full platform control
2. **Platform Admin**: Can create/manage events and users
3. **Event Admin**: Can manage assigned events
4. **Guest**: QR-based limited access

### Permission Resolution

All permissions are resolved server-side via `PermissionResolver` class:

- Super admin can override all rules
- Event admins can only access assigned events
- Guests have permissions based on QR configuration
- Storage limits enforced per event

See `src/utils/permissions.js` for implementation.

## Database Schema

See `docs/FIRESTORE_SCHEMA.md` for complete schema documentation.

### Collections

- `users` - Platform administrators
- `platform_settings` - Global settings
- `pricing_plans` - Subscription tiers
- `events` - Wedding events
- `qrs` - QR code configurations
- `guest_sessions` - Guest session tokens
- `media` - Media file metadata

## Storage Structure

See `docs/STORAGE_STRUCTURE.md` for storage organization.

**Pattern**: `events/{eventId}/media/{uuid}.{ext}`

- All files are private (no public access)
- Access via signed URLs generated by backend
- UUID-based filenames for security

## Security

### Server-Side Enforcement

- All permission checks happen in backend
- No permission logic in frontend
- Super admin can override all rules
- Event expiry blocks uploads
- Storage limits enforced server-side

### Security Rules

Example Firestore and Storage security rules provided in `docs/FIRESTORE_SECURITY_RULES.md`.

**Note**: Backend uses Admin SDK which bypasses security rules. Rules are a secondary defense layer.

## Development

### Code Style

- ES Modules (import/export)
- Async/await for async operations
- Express middleware pattern
- Error handling via middleware

### Adding New Endpoints

1. Create route handler in `src/routes/`
2. Add validation with express-validator
3. Use `asyncHandler` wrapper for error handling
4. Apply appropriate auth middleware
5. Use `PermissionResolver` for permission checks

### Testing

```bash
# Run tests (when implemented)
npm test
```

## Deployment

### Environment Variables

Set production environment variables:

```env
NODE_ENV=production
PORT=3000
CORS_ORIGIN=https://your-frontend-domain.com
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_STORAGE_BUCKET=your-project-id.appspot.com
```

### Firebase Setup

1. Deploy Firestore indexes
2. Deploy security rules
3. Configure Storage rules
4. Set up service account with proper permissions

### Server Deployment

Deploy to your preferred platform (Heroku, AWS, GCP, etc.):

```bash
# Build (if needed)
npm install --production

# Start
npm start
```

## Troubleshooting

### Firebase Initialization Error

- Ensure `config/firebase-service-account.json` exists
- Verify service account has proper permissions
- Check Firebase project ID in `.env`

### Permission Denied Errors

- Verify user role in Firestore `users` collection
- Check custom claims (if using)
- Ensure user `isActive: true`

### Storage Upload Fails

- Check storage bucket name in `.env`
- Verify service account has Storage Admin role
- Check storage limits for event

## License

ISC

## Support

For issues and questions, please refer to the documentation in the `docs/` directory.
