#!/usr/bin/env node
/**
 * Take screenshots of instructor profile Schedule tabs for comparison
 * Usage: node scripts/take-screenshots.mjs
 */

import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from .env.local
const envPath = path.join(__dirname, "../.env.local");
const envContent = fs.readFileSync(envPath, "utf-8");
const envVars = {};
for (const line of envContent.split("\n")) {
  const match = line.match(/^([^=]+)=(.*)$/);
  if (match) {
    envVars[match[1].trim()] = match[2].trim().replace(/^["']|["']$/g, "");
  }
}

const supabaseUrl = envVars.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = envVars.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase credentials in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  console.log("Finding instructors...");

  // Find Luis Martinez and Alexis De La Cruz
  const { data: instructors, error } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in("full_name", ["Luis Martinez", "Alexis De La Cruz"]);

  if (error) {
    console.error("Error fetching instructors:", error.message);
    process.exit(1);
  }

  const luis = instructors.find((i) => i.full_name === "Luis Martinez");
  const alexis = instructors.find((i) => i.full_name === "Alexis De La Cruz");

  if (!luis) {
    console.error("Luis Martinez not found");
    process.exit(1);
  }
  if (!alexis) {
    console.error("Alexis De La Cruz not found");
    process.exit(1);
  }

  console.log(`Found Luis Martinez: ${luis.id}`);
  console.log(`Found Alexis De La Cruz: ${alexis.id}`);

  // Launch browser
  console.log("\nLaunching browser...");
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();

  // We need to be logged in as admin to view the pages
  // For now, let's just take screenshots of the public HTML mockups for comparison
  // since logging in would require session management

  const compareDir = path.join(__dirname, "../compare");

  // Screenshot 1: Luis Martinez Schedule tab
  console.log("\nTaking screenshot of Luis Martinez Schedule tab...");
  try {
    await page.goto(`http://localhost:3000/admin/instructors/${luis.id}?tab=schedule`, {
      waitUntil: "networkidle",
      timeout: 30000,
    });
    await page.screenshot({
      path: path.join(compareDir, "luis-schedule.png"),
      fullPage: true,
    });
    console.log("Saved: compare/luis-schedule.png");
  } catch (e) {
    console.log("Could not screenshot Luis Schedule tab (may require auth):", e.message);
  }

  // Screenshot 2: Alexis De La Cruz Schedule tab
  console.log("\nTaking screenshot of Alexis De La Cruz Schedule tab...");
  try {
    await page.goto(`http://localhost:3000/admin/instructors/${alexis.id}?tab=schedule`, {
      waitUntil: "networkidle",
      timeout: 30000,
    });
    await page.screenshot({
      path: path.join(compareDir, "alexis-schedule.png"),
      fullPage: true,
    });
    console.log("Saved: compare/alexis-schedule.png");
  } catch (e) {
    console.log("Could not screenshot Alexis Schedule tab (may require auth):", e.message);
  }

  // Screenshot 3: Mockup HTML files for comparison
  console.log("\nTaking screenshots of mockup HTML files...");

  const mockupPath = path.join(__dirname, "../app/design-mockups/instructor-profile-mockup");

  await page.goto(`file://${mockupPath}/p-week.html`, { waitUntil: "load" });
  await page.screenshot({
    path: path.join(compareDir, "mockup-week.png"),
    fullPage: true,
  });
  console.log("Saved: compare/mockup-week.png");

  await page.goto(`file://${mockupPath}/p-week-popup.html`, { waitUntil: "load" });
  await page.screenshot({
    path: path.join(compareDir, "mockup-popup.png"),
    fullPage: true,
  });
  console.log("Saved: compare/mockup-popup.png");

  await browser.close();
  console.log("\nDone!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
