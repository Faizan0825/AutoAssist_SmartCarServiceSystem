import crypto from 'node:crypto';
import { connectDatabase, disconnectDatabase, usesTemporaryDatabase } from './config/database.js';
import { UserModel } from './models/user.model.js';
import { hashPassword } from './services/auth.service.js';
import { normalizePhone } from './utils/phone.js';

/** npm run create-admin -- <email> <phone> "<name>"   Creates the first Super Admin and prints a one-time password. */
async function createAdmin() {
  const [email, phoneInput, name] = process.argv.slice(2);
  const phone = normalizePhone(phoneInput || '');
  if (!email?.includes('@') || !phone || !name) {
    throw new Error('Usage: npm run create-admin -- admin@example.com 03001234567 "Full Name"');
  }
  await connectDatabase();
  if (usesTemporaryDatabase()) throw new Error('The configured database could not be reached, so nothing was saved');
  if (await UserModel.exists({ email: email.toLowerCase() })) throw new Error('This email address is already in use');
  const password = crypto.randomBytes(12).toString('base64url');
  await UserModel.create({
    name, email, phone, role: 'ADMIN', adminRole: 'SUPER_ADMIN', emailVerified: true,
    passwordHash: await hashPassword(password),
  });
  console.log(`Created ${email}. Password: ${password}\nSign in and change it now; it is not shown again.`);
  await disconnectDatabase();
}

createAdmin().then(
  () => process.exit(0),
  (error) => {
    console.error(error.message);
    process.exit(1);
  }
);
