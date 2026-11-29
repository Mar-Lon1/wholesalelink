/**
 * WholesaleLink Admin Provisioning Script
 * Creates or updates an ADMIN user safely from environment variables or CLI args.
 *
 * Usage:
 *   ADMIN_EMAIL=admin@wholesalelink.com ADMIN_PASSWORD="StrongPassword123!" npm run db:create-admin
 *   or:
 *   node src/db/createAdmin.js admin@wholesalelink.com "StrongPassword123!" "Platform Admin"
 */

require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
  const email = (process.argv[2] || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.argv[3] || process.env.ADMIN_PASSWORD || '';
  const contactName = (process.argv[4] || process.env.ADMIN_NAME || 'WholesaleLink Admin').trim();

  if (!email || !email.includes('@')) {
    console.error('❌ Please provide a valid ADMIN_EMAIL (env var or 1st CLI argument).');
    process.exit(1);
  }
  if (!password || password.length < 8) {
    console.error('❌ Please provide an ADMIN_PASSWORD of at least 8 characters (env var or 2nd CLI argument).');
    process.exit(1);
  }

  console.log(`⏳ Hashing password for ${email}...`);
  const passwordHash = await bcrypt.hash(password, 12);

  console.log('⏳ Connecting to database and saving admin account...');
  const admin = await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash,
      role: 'ADMIN',
      approvalStatus: 'APPROVED',
      reviewedAt: new Date(),
      rejectionReason: null,
      profile: {
        upsert: {
          update: {
            businessName: 'WholesaleLink Administration',
            contactName,
            active: true,
          },
          create: {
            businessName: 'WholesaleLink Administration',
            contactName,
            phone: '000 000 0000',
            location: 'Accra, Ghana',
            description: 'Marketplace platform administrator overseeing farmer and food vendor approvals.',
            active: true,
          },
        },
      },
    },
    create: {
      email,
      passwordHash,
      role: 'ADMIN',
      approvalStatus: 'APPROVED',
      reviewedAt: new Date(),
      profile: {
        create: {
          businessName: 'WholesaleLink Administration',
          contactName,
          phone: '000 000 0000',
          location: 'Accra, Ghana',
          description: 'Marketplace platform administrator overseeing farmer and food vendor approvals.',
          active: true,
        },
      },
    },
    select: {
      id: true,
      email: true,
      role: true,
      approvalStatus: true,
    },
  });

  console.log(`✅ Admin account ready: ${admin.email} (${admin.role}, ${admin.approvalStatus})`);
}

main()
  .catch((err) => {
    console.error('❌ Failed to create admin account:', err.message);
    if (err.code) console.error('   Prisma/DB error code:', err.code);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
