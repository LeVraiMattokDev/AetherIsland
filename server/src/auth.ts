import bcrypt from "bcryptjs";
import crypto from "node:crypto";

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function makeSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}
