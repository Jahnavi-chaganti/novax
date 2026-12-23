import fs from "node:fs";
import path from "node:path";

const target = (process.argv[2] || "").toLowerCase();
const prismaDir = path.resolve(process.cwd(), "prisma");
const schemaPath = path.join(prismaDir, "schema.prisma");
const sqliteBackup = path.join(prismaDir, "schema.sqlite.prisma");
const pgSource = path.join(prismaDir, "schema.postgresql.prisma");

if (!["sqlite", "postgresql"].includes(target)) {
  console.error("Usage: node scripts/switch-db.mjs <sqlite|postgresql>");
  process.exit(1);
}

if (!fs.existsSync(sqliteBackup) && fs.existsSync(schemaPath)) {
  const current = fs.readFileSync(schemaPath, "utf8");
  if (current.includes('provider = "sqlite"')) {
    fs.writeFileSync(sqliteBackup, current, "utf8");
  }
}

if (target === "postgresql") {
  fs.copyFileSync(pgSource, schemaPath);
  console.log("Switched prisma/schema.prisma to PostgreSQL.");
  console.log("Next: set DATABASE_URL in .env to your PostgreSQL URL and run:");
  console.log("  npx prisma generate && npx prisma db push && npm run db:seed");
} else {
  if (!fs.existsSync(sqliteBackup)) {
    console.error("SQLite backup schema not found at prisma/schema.sqlite.prisma");
    process.exit(1);
  }
  fs.copyFileSync(sqliteBackup, schemaPath);
  console.log("Switched prisma/schema.prisma to SQLite (local fallback).");
  console.log("Next: set DATABASE_URL=\"file:./dev.db\" in .env and run:");
  console.log("  npx prisma generate && npx prisma db push && npm run db:seed");
}
