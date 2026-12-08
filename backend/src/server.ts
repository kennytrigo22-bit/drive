import fs from "fs";
import { createApp } from "@/app";
import { env } from "@/config/env";

fs.mkdirSync(env.STORAGE_ROOT, { recursive: true });
fs.mkdirSync(env.STORAGE_TMP, { recursive: true });

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`ÉQUILIBRE DRIVE backend listening on port ${env.PORT} (${env.NODE_ENV})`);
});
