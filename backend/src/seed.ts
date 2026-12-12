import "dotenv/config";
import bcrypt from "bcryptjs";
import { prisma } from "./lib/prisma";

async function main() {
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

  const existingEvents = await prisma.event.count();
  if (existingEvents === 0) {
    await prisma.event.createMany({
      data: [
        {
          code: "EVT-101",
          title: "Indie Synth Night",
          description: "Live electronic sets with immersive stage lighting.",
          venue: "Echo Pavilion",
          category: "concert",
          date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
          totalSeats: 120,
          availableSeats: 120,
          priceCents: 2500,
        },
        {
          code: "EVT-201",
          title: "Fullstack Engineering Summit",
          description: "Hands-on talks on TypeScript, testing, and distributed systems.",
          venue: "Civic Tech Hall",
          category: "conference",
          date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          totalSeats: 200,
          availableSeats: 200,
          priceCents: 4900,
        },
        {
          code: "EVT-301",
          title: "Acoustic Courtyard Sessions",
          description: "Intimate evening performances under open skies.",
          venue: "Botanical Amphitheater",
          category: "theatre",
          date: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
          totalSeats: 60,
          availableSeats: 60,
          priceCents: 1800,
        },
      ],
    });
  }

  console.log(`Seed complete. Admin: ${adminEmail} / ${adminPassword}`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
