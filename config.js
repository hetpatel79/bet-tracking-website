import "dotenv/config";
import { randomBytes } from "crypto";

// The key that signs login tokens. Set JWT_SECRET on the server. Without it a random key is made at start-up,
// so nobody can forge a login with a key found in the code (everyone just has to sign in again after a restart).
export const JWT_SECRET =
  process.env.JWT_SECRET ||
  (() => {
    console.warn("JWT_SECRET is not set. Using a temporary random key; logins will not survive a restart. Set JWT_SECRET on the server.");
    return randomBytes(48).toString("hex");
  })();
