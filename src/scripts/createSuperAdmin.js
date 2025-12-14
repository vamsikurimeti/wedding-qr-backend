/**
 * Script to create a super admin user in Firestore
 * 
 * Usage:
 * node src/scripts/createSuperAdmin.js <firebase-auth-uid> <email> [displayName]
 * 
 * Example:
 * node src/scripts/createSuperAdmin.js 9pr82MJ52KUBKuB7Wrm1oWFeemE3 admin@example.com "Super Admin"
 */

import '../config/firebase.js';
import { db, auth } from '../config/firebase.js';

const [,, uid, email, displayName] = process.argv;

if (!uid || !email) {
  console.error('Usage: node src/scripts/createSuperAdmin.js <firebase-auth-uid> <email> [displayName]');
  process.exit(1);
}

async function createSuperAdmin() {
  try {
    // Verify user exists in Firebase Auth
    let userRecord;
    try {
      userRecord = await auth.getUser(uid);
      console.log(`✓ Found user in Firebase Auth: ${userRecord.email}`);
    } catch (error) {
      console.error('✗ Error: User not found in Firebase Authentication');
      console.error('  Please create the user in Firebase Console → Authentication first');
      process.exit(1);
    }

    // Check if user document already exists
    const existingUser = await db.collection('users').doc(uid).get();
    
    if (existingUser.exists) {
      const existingData = existingUser.data();
      console.log('⚠ User document already exists:');
      console.log(`  Role: ${existingData.role}`);
      console.log(`  Email: ${existingData.email}`);
      console.log(`  Active: ${existingData.isActive}`);
      
      // Ask if they want to update
      console.log('\nTo update the user, use the API endpoint:');
      console.log(`PUT /api/super-admin/users/${uid}/enable`);
      process.exit(0);
    }

    // Create user document
    const userData = {
      uid,
      email: email || userRecord.email,
      role: 'super_admin',
      displayName: displayName || userRecord.displayName || 'Super Admin',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await db.collection('users').doc(uid).set(userData);

    console.log('\n✓ Super admin user created successfully!');
    console.log('\nUser Details:');
    console.log(`  UID: ${uid}`);
    console.log(`  Email: ${userData.email}`);
    console.log(`  Role: ${userData.role}`);
    console.log(`  Display Name: ${userData.displayName}`);
    console.log(`  Active: ${userData.isActive}`);
    console.log('\nYou can now login and access super admin endpoints.');
    
  } catch (error) {
    console.error('✗ Error creating super admin:', error.message);
    process.exit(1);
  }
}

createSuperAdmin();

