import { randomBytes, createHash } from "node:crypto";

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${randomBytes(4).toString("hex")}`;
}

export function createRoomCode(): string {
  return randomBytes(3).toString("hex").toUpperCase();
}

export function hashPassword(password: string): string {
  return createHash("sha256").update(password).digest("hex");
}
