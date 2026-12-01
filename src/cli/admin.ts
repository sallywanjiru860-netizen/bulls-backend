import { emitKeypressEvents } from "node:readline";
import { createInterface } from "node:readline/promises";
import { z } from "zod";
import { connectDatabase, disconnectDatabase } from "../config/database.js";
import {
  createAdminAccount,
  deleteAdminAccount,
  initializeAdminManagement,
  issueInitialRegistrationCode,
  listAdmins,
} from "../services/admin-management.service.js";

const emailSchema = z.string().trim().email().max(254);
const passwordSchema = z.string().min(6).max(128);

async function askLine(prompt: string): Promise<string> {
  const interfaceInstance = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return await interfaceInstance.question(prompt);
  } finally {
    interfaceInstance.close();
  }
}

async function askSecret(prompt: string): Promise<string> {
  if (!process.stdin.isTTY) {
    throw new Error("Hidden password entry requires an interactive terminal.");
  }
  emitKeypressEvents(process.stdin);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  process.stdout.write(prompt);

  return new Promise((resolve, reject) => {
    let value = "";
    const cleanup = () => {
      process.stdin.removeListener("keypress", onKeypress);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
    };
    const onKeypress = (character: string, key?: { name?: string; ctrl?: boolean }) => {
      if (key?.ctrl && key.name === "c") {
        cleanup();
        reject(new Error("Password entry cancelled."));
      } else if (key?.name === "return") {
        cleanup();
        resolve(value);
      } else if (key?.name === "backspace") {
        value = value.slice(0, -1);
      } else if (character && character.length === 1 && character >= " ") {
        value += character;
      }
    };
    process.stdin.on("keypress", onKeypress);
  });
}

function showAdmins(
  admins: Array<{ id: string; email: string; role?: string; createdAt?: Date }>,
): void {
  if (admins.length === 0) {
    console.log("No admin accounts exist yet.");
    return;
  }
  console.table(
    admins.map((admin) => ({
      id: admin.id,
      email: admin.email,
      role: admin.role ?? "admin",
      created: admin.createdAt?.toISOString() ?? "unknown",
    })),
  );
}

async function createAdmin(): Promise<void> {
  const email = emailSchema.parse(await askLine("Admin email: "));
  const password = passwordSchema.parse(await askSecret("Password (hidden, min 6 characters): "));
  const confirmation = await askSecret("Confirm password: ");
  if (password !== confirmation) throw new Error("Passwords do not match.");
  const admin = await createAdminAccount(email, password);
  console.log(`Created admin account: ${admin.email} (${admin.id}).`);
  console.log("Any pending public registration code has been invalidated.");
}

async function deleteAdmin(): Promise<void> {
  const admins = await listAdmins();
  showAdmins(admins);
  if (admins.length === 0) return;

  const id = (await askLine("Admin ID to delete: ")).trim();
  const selected = admins.find((admin) => admin.id === id);
  if (!selected) throw new Error("No admin account has that ID.");
  const confirmation = (await askLine(`Type ${selected.email} to confirm deletion: `)).trim();
  if (confirmation.toLowerCase() !== selected.email.toLowerCase()) {
    throw new Error("Deletion cancelled because the email did not match.");
  }
  await deleteAdminAccount(selected.id);
  console.log(`Deleted admin account: ${selected.email}.`);
  if (admins.length === 1) {
    console.log("No admin accounts remain. Public registration stays closed; create an account here.");
  }
}

async function createRegistrationCode(): Promise<void> {
  const code = await issueInitialRegistrationCode();
  console.log("\nOne-time admin registration code (shown only once):");
  console.log(code);
  console.log(
    "\nEnter this code on the registration form within 30 minutes. Generating another code invalidates this one.",
  );
}

async function main(): Promise<void> {
  await connectDatabase();
  try {
    await initializeAdminManagement();
    console.log("Boutique admin manager");
    let running = true;
    while (running) {
      console.log("\n1) List admins\n2) Create admin\n3) Delete admin");
      console.log("4) Generate initial registration code\n5) Exit");
      const choice = (await askLine("Choose an action: ")).trim();
      try {
        switch (choice) {
          case "1":
            showAdmins(await listAdmins());
            break;
          case "2":
            await createAdmin();
            break;
          case "3":
            await deleteAdmin();
            break;
          case "4":
            await createRegistrationCode();
            break;
          case "5":
            running = false;
            break;
          default:
            console.log("Choose a number from 1 to 5.");
        }
      } catch (error) {
        console.error(error instanceof Error ? error.message : "Admin action failed.");
      }
    }
  } finally {
    await disconnectDatabase();
  }
}

void main().catch((error: unknown) => {
  console.error("Admin manager could not start:", error);
  process.exitCode = 1;
});
