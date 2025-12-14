# Setup Guide

Step-by-step guide to set up the Wedding QR Photo & Video Platform backend.

## Prerequisites

1. **Node.js 18+** installed
2. **Firebase project** created
3. **Firebase CLI** (optional, for deploying rules)

## Step 1: Firebase Project Setup

### 1.1 Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project"
3. Enter project name and follow setup wizard
4. Note your **Project ID**

### 1.2 Enable Services

#### Authentication
1. Go to Authentication → Get Started
2. Enable **Email/Password** provider
3. (Optional) Enable other providers as needed

#### Firestore Database
1. Go to Firestore Database → Create Database
2. Start in **Production mode** (we'll add rules later)
3. Choose a location for your database

#### Storage
1. Go to Storage → Get Started
2. Start in **Production mode** (we'll add rules later)
3. Use default bucket or create new one

### 1.3 Get Service Account Key

1. Go to Project Settings → Service Accounts
2. Click "Generate new private key"
3. Download the JSON file
4. Save it as `backend/config/firebase-service-account.json`

**⚠️ Important**: Never commit this file to version control!

## Step 2: Backend Setup

### 2.1 Install Dependencies

```bash
cd backend
npm install
```

### 2.2 Configure Environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
PORT=3000
NODE_ENV=development
CORS_ORIGIN=http://localhost:4200
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_STORAGE_BUCKET=your-project-id.appspot.com
```

### 2.3 Place Service Account Key

Copy your downloaded service account JSON to:
```
backend/config/firebase-service-account.json
```

## Step 3: Firestore Setup

### 3.1 Create Indexes

Go to Firestore → Indexes and create the following:

#### users collection
- `role` (Ascending)
- `isActive` (Ascending)
- `createdAt` (Descending)

#### pricing_plans collection
- `isActive` (Ascending)
- `storageLimitGB` (Ascending)

#### events collection
- `pricingPlanId` (Ascending)
- `adminIds` (Array-contains)
- `expiresAt` (Ascending)
- `createdAt` (Descending)

#### qrs collection
- `eventId` (Ascending)
- `isActive` (Ascending)
- `createdAt` (Descending)

#### guest_sessions collection
- `qrId` (Ascending)
- `eventId` (Ascending)
- `isActive` (Ascending)
- `expiresAt` (Ascending)
- `createdAt` (Descending)

#### media collection
- `eventId` (Ascending)
- `qrId` (Ascending)
- `sessionId` (Ascending)
- `isApproved` (Ascending)
- `uploadedAt` (Descending)
- Composite: `eventId` + `isApproved` (Ascending + Ascending)
- Composite: `eventId` + `uploadedAt` (Ascending + Descending)

### 3.2 Deploy Security Rules

1. Go to Firestore → Rules
2. Copy rules from `docs/FIRESTORE_SECURITY_RULES.md`
3. Paste into Rules editor
4. Click "Publish"

### 3.3 Create Initial Data

#### Create Super Admin User

1. Create user in Firebase Authentication
2. Add user document to Firestore:

```javascript
// In Firebase Console → Firestore
// Collection: users
// Document ID: <firebase-auth-uid>

{
  uid: "<firebase-auth-uid>",
  email: "admin@example.com",
  role: "super_admin",
  displayName: "Super Admin",
  isActive: true,
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now()
}
```

#### Create Pricing Plans

```javascript
// Collection: pricing_plans

// Basic Plan
{
  name: "Basic",
  storageLimitGB: 10,
  price: 0,
  features: [],
  isActive: true,
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now()
}

// Premium Plan
{
  name: "Premium",
  storageLimitGB: 50,
  price: 99.99,
  currency: "USD",
  features: ["unlimited_guests", "priority_support"],
  isActive: true,
  createdAt: Timestamp.now(),
  updatedAt: Timestamp.now()
}
```

#### Create Platform Settings

```javascript
// Collection: platform_settings
// Document ID: main

{
  maintenanceMode: false,
  maxStoragePerEventGB: 200,
  defaultPricingPlanId: "<basic-plan-id>",
  features: {
    guestUploads: true,
    approvalWorkflow: true
  },
  updatedAt: Timestamp.now(),
  updatedBy: "<super-admin-uid>"
}
```

## Step 4: Storage Setup

### 4.1 Deploy Storage Rules

1. Go to Storage → Rules
2. Copy rules from `docs/FIRESTORE_SECURITY_RULES.md` (Storage section)
3. Paste into Rules editor
4. Click "Publish"

### 4.2 Verify Bucket Name

Ensure your `.env` has the correct bucket name:
```
FIREBASE_STORAGE_BUCKET=your-project-id.appspot.com
```

## Step 5: Test the Server

### 5.1 Start Server

```bash
npm run dev
```

You should see:
```
Server running on port 3000
Environment: development
Firebase Admin SDK initialized successfully
```

### 5.2 Test Health Endpoint

```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:00:00.000Z"
}
```

### 5.3 Test Authentication

Get a Firebase Auth token from your frontend or Firebase Console, then:

```bash
curl -H "Authorization: Bearer <your-token>" \
     http://localhost:3000/api/super-admin/pricing-plans
```

## Step 6: (Optional) Set Custom Claims

For better performance, set custom claims on user tokens:

```javascript
// Run this script once per user (or integrate into user creation flow)
const admin = require('firebase-admin');
const serviceAccount = require('./config/firebase-service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

// Set custom claims
admin.auth().setCustomUserClaims('user-uid', {
  role: 'super_admin',
  isActive: true
});
```

This allows security rules to check roles without reading Firestore.

## Step 7: Frontend Integration

### 7.1 Get Firebase Config

1. Go to Project Settings → General
2. Scroll to "Your apps"
3. Copy Firebase config object

### 7.2 Configure Frontend

In your Angular frontend, configure Firebase:

```typescript
// environment.ts
export const environment = {
  firebase: {
    apiKey: "...",
    authDomain: "...",
    projectId: "...",
    storageBucket: "...",
    messagingSenderId: "...",
    appId: "..."
  },
  apiUrl: "http://localhost:3000"
};
```

### 7.3 Make API Calls

```typescript
// Get Firebase Auth token
const token = await this.auth.currentUser.getIdToken();

// Make API call
const response = await fetch(`${environment.apiUrl}/api/events`, {
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  }
});
```

## Troubleshooting

### Firebase Initialization Error

**Error**: `Error initializing Firebase Admin SDK`

**Solution**:
- Verify `config/firebase-service-account.json` exists
- Check file path is correct
- Verify JSON is valid

### Permission Denied

**Error**: `Permission denied` in Firestore

**Solution**:
- Check security rules are deployed
- Verify user role in Firestore `users` collection
- Check user `isActive: true`

### CORS Errors

**Error**: CORS policy blocked

**Solution**:
- Update `CORS_ORIGIN` in `.env`
- Restart server after changing `.env`

### Storage Upload Fails

**Error**: Storage upload returns 403

**Solution**:
- Verify service account has "Storage Admin" role
- Check storage bucket name in `.env`
- Verify storage rules are deployed

## Next Steps

1. **Create your first event** via API
2. **Create QR codes** for the event
3. **Test guest flow** by generating a session token
4. **Upload test media** via guest API
5. **Test approval workflow** via admin API

## Production Deployment

1. Set `NODE_ENV=production` in `.env`
2. Use environment variables from your hosting platform
3. Ensure service account key is securely stored
4. Set up monitoring and logging
5. Configure rate limiting
6. Set up backup strategy for Firestore
7. Configure CDN for media files (optional)

## Support

Refer to:
- `README.md` - General documentation
- `API_REFERENCE.md` - API endpoint details
- `FIRESTORE_SCHEMA.md` - Database structure
- `FIRESTORE_SECURITY_RULES.md` - Security configuration
- `STORAGE_STRUCTURE.md` - Storage organization
