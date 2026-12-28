import "dotenv/config";
import { prisma, transaction } from "../src/lib/prisma";
import { firstAdmin, setup } from "./setup";

transaction(async (tx) => {
  await setup(tx);
  await firstAdmin(tx, process.env.ADMIN_USERNAME, process.env.ADMIN_PASSWORD);
})
  .then(() => console.log("Basic records are ready."))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
