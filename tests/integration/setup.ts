import "dotenv/config";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("Set TEST_DATABASE_URL to an empty database made only for tests");
if (url === process.env.DATABASE_URL) throw new Error("TEST_DATABASE_URL must not be the database of the app: it is wiped");
process.env.DATABASE_URL = url;
