import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "./lib/prisma";

export async function ensureSeeded() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@eventora.local";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "Admin123!";
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: "Event Admin",
      email: adminEmail,
      passwordHash,
      role: "ADMIN",
    },
  });

  const sampleEvents = [
    {
      code: "EVT-101",
      title: "Indie Synth Night",
      description: "Live electronic sets with immersive stage lighting.",
      venue: "Echo Pavilion",
      category: "concert",
      daysOut: 7,
      totalSeats: 120,
      priceCents: 49900,
    },
    {
      code: "EVT-201",
      title: "Fullstack Engineering Summit",
      description: "Hands-on talks on TypeScript, testing, and distributed systems.",
      venue: "Civic Tech Hall",
      category: "conference",
      daysOut: 14,
      totalSeats: 200,
      priceCents: 149900,
    },
    {
      code: "EVT-301",
      title: "Acoustic Courtyard Sessions",
      description: "Intimate evening performances under open skies.",
      venue: "Botanical Amphitheater",
      category: "theatre",
      daysOut: 21,
      totalSeats: 60,
      priceCents: 29900,
    },
    {
      code: "EVT-401",
      title: "City Stadium Championship",
      description: "Floodlit evening finals with reserved grandstand seating.",
      venue: "Metro Sports Arena",
      category: "sports",
      daysOut: 28,
      totalSeats: 300,
      priceCents: 79900,
    },
  ];

  const existingEvents = await prisma.event.count();
  if (existingEvents === 0) {
    await prisma.event.createMany({
      data: sampleEvents.map((ev) => ({
        code: ev.code,
        title: ev.title,
        description: ev.description,
        venue: ev.venue,
        category: ev.category,
        date: new Date(Date.now() + ev.daysOut * 24 * 60 * 60 * 1000),
        totalSeats: ev.totalSeats,
        availableSeats: ev.totalSeats,
        priceCents: ev.priceCents,
      })),
    });
  } else {
    for (const ev of sampleEvents) {
      await prisma.event.updateMany({
        where: { code: ev.code, priceCents: { lt: 10000 } },
        data: { priceCents: ev.priceCents },
      });
    }
  }

  await prisma.coupon.upsert({
    where: { code: "WELCOME10" },
    update: {},
    create: {
      code: "WELCOME10",
      discountType: "PERCENT",
      value: 10,
      maxUses: 500,
      active: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: "EARLY5" },
    update: {},
    create: {
      code: "EARLY5",
      discountType: "FIXED",
      value: 500,
      maxUses: 500,
      active: true,
    },
  });

  await prisma.coupon.upsert({
    where: { code: "EARLY100" },
    update: {},
    create: {
      code: "EARLY100",
      discountType: "FIXED",
      value: 10000,
      maxUses: 500,
      active: true,
    },
  });

  return { adminEmail };
}

if (require.main === module) {
  ensureSeeded()
    .then(({ adminEmail }) => {
      console.log(`Seed complete. Admin: ${adminEmail}`);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
