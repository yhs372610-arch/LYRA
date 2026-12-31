// Cloud Functions 핸들러를 로컬 HTTP 서버로 띄운다. 데이터는 Firebase 에뮬레이터에만 저장된다.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const PROJECT = "demo-lyra"; // "demo-" 접두사: Firebase가 실제 프로젝트에 접근하지 않는 ID
process.env.GCLOUD_PROJECT = PROJECT;
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: PROJECT });
process.env.FIRESTORE_EMULATOR_HOST ??= "127.0.0.1:8080";
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= "127.0.0.1:9099";
process.env.GEMINI_API_KEY = "fake-key-for-local-test";
process.env.ADMIN_BOOTSTRAP_EMAIL = "owner@example.com";

const { installFakeGemini } = await import("./fakeGemini.mjs");
installFakeGemini();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(root, "package.json"));
const functions = require(path.resolve(root, process.env.LYRA_ENTRY ?? "lib/index.js"));
const express = require("express");
export const admin = require("firebase-admin");

export function start(port = 0) {
  const app = express();
  app.use(express.json({ limit: "32mb" }));
  for (const [name, handler] of Object.entries(functions)) app.all(`/${name}`, handler);
  return new Promise((resolve) => {
    const server = app.listen(port, "127.0.0.1", () => resolve(server));
  });
}
