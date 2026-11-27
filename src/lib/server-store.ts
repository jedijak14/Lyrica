import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import type { SavedLyricVideo, UserProfile } from "./types";

interface StoredUser extends UserProfile {
  passwordHash: string;
  salt: string;
}

interface DatabaseSchema {
  users: StoredUser[];
  videos: SavedLyricVideo[];
}

const SECRET =
  process.env.LYRICA_AUTH_SECRET || "lyrica-braccato-studio-hmac-secret-2026-v1";

function getDbFilePath(): string {
  // On Vercel serverless, /tmp is writable; locally use .lyrica-data inside workspace or /tmp fallback
  const localDir = path.join(process.cwd(), ".lyrica-data");
  try {
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    fs.accessSync(localDir, fs.constants.W_OK);
    return path.join(localDir, "db.json");
  } catch {
    const tmpDir = path.join(os.tmpdir(), "lyrica-data");
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }
    return path.join(tmpDir, "db.json");
  }
}

function readDb(): DatabaseSchema {
  const file = getDbFilePath();
  try {
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, "utf8");
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        videos: Array.isArray(parsed.videos) ? parsed.videos : [],
      };
    }
  } catch {
    // ignore corrupt/empty
  }
  return { users: [], videos: [] };
}

function writeDb(db: DatabaseSchema): void {
  const file = getDbFilePath();
  try {
    fs.writeFileSync(file, JSON.stringify(db, null, 2), "utf8");
  } catch {
    // ignore read-only fs errors gracefully
  }
}

export function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .pbkdf2Sync(password, usedSalt, 100_000, 64, "sha512")
    .toString("hex");
  return { hash, salt: usedSalt };
}

export function signSessionToken(profile: UserProfile): string {
  const payload = Buffer.from(
    JSON.stringify({
      id: profile.id,
      email: profile.email,
      displayName: profile.displayName,
      createdAt: profile.createdAt,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 30, // 30 days
    })
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");

  return `${payload}.${sig}`;
}

export function verifySessionToken(token?: string | null): UserProfile | null {
  if (!token || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", SECRET)
    .update(payload)
    .digest("base64url");

  if (sig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.exp === "number" && data.exp < Date.now()) return null;
    return {
      id: String(data.id),
      email: String(data.email),
      displayName: String(data.displayName),
      createdAt: String(data.createdAt),
    };
  } catch {
    return null;
  }
}

export function registerAccount(
  email: string,
  password: string,
  displayName: string
): { user: UserProfile } | { error: string } {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes("@")) {
    return { error: "Please enter a valid email address." };
  }
  if (password.length < 6) {
    return { error: "Password must be at least 6 characters." };
  }

  const db = readDb();
  if (db.users.some((u) => u.email === normalizedEmail)) {
    return { error: "An account with this email already exists. Try signing in." };
  }

  const { hash, salt } = hashPassword(password);
  const newUser: StoredUser = {
    id: `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`,
    email: normalizedEmail,
    displayName: displayName.trim() || normalizedEmail.split("@")[0],
    createdAt: new Date().toISOString(),
    passwordHash: hash,
    salt,
  };

  db.users.push(newUser);
  writeDb(db);

  return {
    user: {
      id: newUser.id,
      email: newUser.email,
      displayName: newUser.displayName,
      createdAt: newUser.createdAt,
    },
  };
}

export function authenticateAccount(
  email: string,
  password: string
): { user: UserProfile } | { error: string } {
  const normalizedEmail = email.trim().toLowerCase();
  const db = readDb();
  const found = db.users.find((u) => u.email === normalizedEmail);
  if (!found) {
    return { error: "Invalid email or password." };
  }

  const { hash } = hashPassword(password, found.salt);
  if (hash !== found.passwordHash) {
    return { error: "Invalid email or password." };
  }

  return {
    user: {
      id: found.id,
      email: found.email,
      displayName: found.displayName,
      createdAt: found.createdAt,
    },
  };
}

export function listUserVideos(userId: string): SavedLyricVideo[] {
  const db = readDb();
  return db.videos
    .filter((v) => v.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function saveUserVideo(video: SavedLyricVideo): SavedLyricVideo {
  const db = readDb();
  const existingIdx = db.videos.findIndex((v) => v.id === video.id && v.userId === video.userId);
  if (existingIdx >= 0) {
    db.videos[existingIdx] = video;
  } else {
    db.videos.unshift(video);
  }
  writeDb(db);
  return video;
}

export function deleteUserVideo(userId: string, videoId: string): boolean {
  const db = readDb();
  const before = db.videos.length;
  db.videos = db.videos.filter((v) => !(v.userId === userId && v.id === videoId));
  if (db.videos.length !== before) {
    writeDb(db);
    return true;
  }
  return false;
}
