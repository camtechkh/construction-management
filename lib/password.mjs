import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);

/** @param {string} password */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = /** @type {Buffer} */ (await derive(password, salt, 64));
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

/** @param {string} password @param {string} stored */
export async function verifyPassword(password, stored) {
  const [salt, key] = stored.split(":").map((part) => Buffer.from(part, "hex"));
  const actual = /** @type {Buffer} */ (await derive(password, salt, 64));
  return timingSafeEqual(actual, key);
}
