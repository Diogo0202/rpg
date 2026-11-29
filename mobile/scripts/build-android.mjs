import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const windows = process.platform === "win32";
const defaultSdk = {
  win32: join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Android", "Sdk"),
  darwin: join(homedir(), "Library", "Android", "sdk"),
  linux: join(homedir(), "Android", "Sdk"),
}[process.platform];
const env = { ...process.env };
if (!env.ANDROID_HOME && !env.ANDROID_SDK_ROOT && defaultSdk && existsSync(defaultSdk)) {
  env.ANDROID_HOME = defaultSdk;
}

const task = ":app:assembleDebug";
const command = windows ? (process.env.ComSpec ?? "cmd.exe") : "sh";
const args = windows ? ["/d", "/c", "gradlew.bat", task] : ["./gradlew", task];
const result = spawnSync(command, args, {
  cwd: fileURLToPath(new URL("../android/", import.meta.url)),
  env,
  stdio: "inherit",
});
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
