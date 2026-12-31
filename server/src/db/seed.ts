import { connectDatabase, disconnectDatabase } from './connect.js';
import { hashPassword } from '../lib/auth.js';
import { calculateInvoiceTotals, type GstMode } from '../lib/money.js';
import { ClientModel } from '../models/client.js';
import { InvoiceModel, type InvoiceItem } from '../models/invoice.js';
import { PasswordResetTokenModel } from '../models/password-reset-token.js';
import { RefreshTokenModel } from '../models/refresh-token.js';
import { UserModel } from '../models/user.js';

const DEMO_EMAIL = 'demo@ledgerly.app';
const DEMO_PASSWORD = 'Demo1234!';

function dateFromToday(days: number): Date {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function item(
  description: string,
  quantity: number,
  rateRupees: number,
  gstRate = 18,
  hsnSac = '998314',
): InvoiceItem {
  return {
    description,
    hsnSac,
    quantity,
    ratePaise: rateRupees * 100,
    gstRate,
  };
}

export async function seedDemoWorkspace() {
  const previous = await UserModel.findOne({ email: DEMO_EMAIL });
  if (previous) {
    await Promise.all([
      InvoiceModel.deleteMany({ owner: previous._id }),
      ClientModel.deleteMany({ owner: previous._id }),
      RefreshTokenModel.deleteMany({ user: previous._id }),
      PasswordResetTokenModel.deleteMany({ user: previous._id }),
    ]);
    await UserModel.deleteOne({ _id: previous._id });
  }

  const user = await UserModel.create({
    name: 'Aarav Mehta',
    email: DEMO_EMAIL,
    passwordHash: await hashPassword(DEMO_PASSWORD),
    business: {
      name: 'Paper Kite Studio',
      email: 'hello@paperkite.studio',
      phone: '+91 98450 11223',
      address: '4th Floor, 12 Indiranagar 100ft Road\nBengaluru, Karnataka 560038',
      website: 'paperkite.studio',
      gstin: '29ABCDE1234F1Z5',
      signature: 'Aarav Mehta',
    },
    bank: {
      accountName: 'Paper Kite Studio',
      bankName: 'HDFC Bank',
      accountNumber: '50100233445566',
      ifsc: 'HDFC0001234',
      upiId: 'paperkite@okhdfcbank',
    },
  });

  const clientInputs = [
    {
      name: 'Northstar Labs',
      email: 'accounts@northstarlabs.in',
      phone: '+91 99001 23456',
      address: 'WeWork Galaxy, Residency Road\nBengaluru, Karnataka 560025',
      website: 'northstarlabs.in',
      gstin: '29AAACN2345K1Z8',
      state: 'Karnataka',
    },
    {
      name: 'Meridian & Co.',
      email: 'finance@meridian.co',
      phone: '+91 98200 88771',
      address: '21A Pali Hill, Bandra West\nMumbai, Maharashtra 400050',
      website: 'meridian.co',
      gstin: '27AABCM8123P1Z2',
      state: 'Maharashtra',
    },
    {
      name: 'Atlas Foundry',
      email: 'projects@atlasfoundry.in',
      phone: '+91 98220 55661',
      address: 'Unit 7, Kalyani Nagar\nPune, Maharashtra 411006',
      website: 'atlasfoundry.in',
      gstin: '27AACCA9911F1Z4',
      state: 'Maharashtra',
    },
    {
      name: 'Studio Sable',
      email: 'hello@studiosable.design',
      phone: '+91 88060 44321',
      address: 'Villa 9, Anjuna Mapusa Road\nGoa 403509',
      website: 'studiosable.design',
      gstin: '',
      state: 'Goa',
    },
    {
      name: 'Bytecraft Systems',
      email: 'billing@bytecraft.dev',
      phone: '+91 90000 77884',
      address: 'T-Hub, Raidurg\nHyderabad, Telangana 500081',
      website: 'bytecraft.dev',
      gstin: '36AABCY4477L1Z9',
      state: 'Telangana',
    },
  ];

  const clients = await ClientModel.insertMany(
    clientInputs.map((client) => ({ ...client, owner: user._id })),
  );
  const byName = new Map(clients.map((client) => [client.name, client]));

  const invoiceDrafts: Array<{
    client: string;
    project: string;
    issue: number;
    due: number;
    status: 'draft' | 'open' | 'paid';
    items: InvoiceItem[];
    notes?: string;
  }> = [
    {
      client: 'Northstar Labs',
      project: 'Product design retainer — November',
      issue: -42,
      due: -12,
      status: 'open',
      items: [
        item('Product design retainer', 1, 85000, 18, '998314'),
        item('Design system maintenance', 12, 2200, 18, '998314'),
      ],
      notes: 'Thank you for the continued partnership. Payment due within 30 days.',
    },
    {
      client: 'Meridian & Co.',
      project: 'Brand identity system',
      issue: -36,
      due: -6,
      status: 'open',
      items: [
        item('Brand strategy workshop', 2, 18000, 18, '998311'),
        item('Visual identity system', 1, 120000, 18, '998311'),
      ],
      notes: '50% milestone invoice. Final files are shared after settlement.',
    },
    {
      client: 'Atlas Foundry',
      project: 'Manufacturing dashboard',
      issue: -28,
      due: -4,
      status: 'open',
      items: [
        item('Dashboard UX & UI', 1, 96000, 18, '998314'),
        item('Frontend implementation support', 18, 3200, 18, '998314'),
      ],
    },
    {
      client: 'Bytecraft Systems',
      project: 'Developer portal — sprint 8',
      issue: -20,
      due: 10,
      status: 'open',
      items: [
        item('Senior frontend engineering', 34, 3600, 18, '998313'),
        item('Code review & release support', 6, 4200, 18, '998313'),
      ],
      notes: 'Wire transfer preferred. Reference the invoice number in the transfer note.',
    },
    {
      client: 'Studio Sable',
      project: 'Editorial website design',
      issue: -14,
      due: 16,
      status: 'open',
      items: [
        item('Art direction and page design', 1, 74000, 18, '998311'),
        item('Responsive design pass', 1, 18000, 18, '998311'),
      ],
    },
    {
      client: 'Northstar Labs',
      project: 'Research synthesis sprint',
      issue: -7,
      due: 23,
      status: 'open',
      items: [item('Discovery research and synthesis', 1, 65000, 18, '998314')],
    },
    {
      client: 'Meridian & Co.',
      project: 'Campaign landing pages',
      issue: -60,
      due: -30,
      status: 'paid',
      items: [
        item('Campaign landing page design', 3, 22000, 18, '998311'),
        item('Responsive build handoff', 1, 15000, 18, '998311'),
      ],
      notes: 'Paid via bank transfer.',
    },
    {
      client: 'Atlas Foundry',
      project: 'Investor deck refresh',
      issue: -52,
      due: -22,
      status: 'paid',
      items: [item('Presentation design', 14, 2800, 18, '998311')],
    },
    {
      client: 'Studio Sable',
      project: 'Brand guidelines',
      issue: -45,
      due: -15,
      status: 'paid',
      items: [
        item('Brand book and usage guidelines', 1, 52000, 18, '998311'),
        item('Asset library preparation', 1, 9000, 18, '998311'),
      ],
    },
    {
      client: 'Bytecraft Systems',
      project: 'Design partner retainer — October',
      issue: -80,
      due: -50,
      status: 'paid',
      items: [item('Design partner retainer', 1, 110000, 18, '998314')],
    },
    {
      client: 'Northstar Labs',
      project: 'Onboarding flow exploration',
      issue: -120,
      due: -90,
      status: 'paid',
      items: [
        item('Experience audit', 1, 38000, 18, '998314'),
        item('Onboarding concept design', 1, 62000, 18, '998314'),
      ],
    },
    {
      client: 'Meridian & Co.',
      project: 'Q1 content design',
      issue: -4,
      due: 26,
      status: 'draft',
      items: [
        item('Content design — social templates', 8, 3500, 18, '998311'),
        item('Motion guidelines workshop', 1, 24000, 18, '998311'),
      ],
      notes: 'Draft — awaiting final scope confirmation.',
    },
    {
      client: 'Bytecraft Systems',
      project: 'Design system office hours',
      issue: 0,
      due: 15,
      status: 'draft',
      items: [item('Design system office hours', 8, 4500, 18, '998314')],
    },
    {
      client: 'Atlas Foundry',
      project: 'Website content migration',
      issue: -16,
      due: 14,
      status: 'open',
      items: [
        item('Content migration and QA', 26, 2400, 18, '998314'),
        item('Analytics event setup', 1, 18500, 18, '998314'),
      ],
    },
  ];

  const invoiceDocs = invoiceDrafts.map((entry, index) => {
    const client = byName.get(entry.client);
    if (!client) throw new Error(`Missing seed client: ${entry.client}`);
    const gstMode: GstMode = client.state === 'Karnataka' ? 'intra' : 'inter';
    const totals = calculateInvoiceTotals(entry.items, gstMode);
    const issueDate = dateFromToday(entry.issue);
    return {
      owner: user._id,
      client: client._id,
      number: `INV-${1001 + index}`,
      project: entry.project,
      issueDate,
      dueDate: dateFromToday(entry.due),
      items: entry.items,
      gstMode,
      notes: entry.notes ?? '',
      signature: 'Aarav Mehta',
      status: entry.status,
      ...totals,
      ...(entry.status === 'paid' ? { paidAt: dateFromToday(entry.due + 3) } : {}),
    };
  });

  await InvoiceModel.insertMany(invoiceDocs);
  await UserModel.updateOne(
    { _id: user._id },
    { $set: { nextInvoiceSeq: 1001 + invoiceDocs.length } },
  );

  console.log('[seed] Demo workspace created');
  console.log(`[seed] Email: ${DEMO_EMAIL}`);
  console.log(`[seed] Password: ${DEMO_PASSWORD}`);
  console.log(`[seed] ${clients.length} clients and ${invoiceDocs.length} invoices`);
}

const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'));

if (isDirectRun) {
  connectDatabase()
    .then(async () => {
      console.log('[seed] Connected to MongoDB');
      await seedDemoWorkspace();
      await disconnectDatabase();
    })
    .catch(async (error) => {
      console.error('[seed] Failed:', error);
      await disconnectDatabase();
      process.exit(1);
    });
}
