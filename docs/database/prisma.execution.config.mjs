// Supply the approved encrypted ProductFlow_Dev connection from a secure environment.
// Loading this configuration does not connect. Never load a local .env file here.
const url = process.env.PRODUCT_FLOW_DB_EXEC_URL;
if (!url?.startsWith("sqlserver://")) {
  throw new Error("Set PRODUCT_FLOW_DB_EXEC_URL to the approved SQL Server connection.");
}

const executionConfig = {
  schema: "./schema.prisma",
  migrations: { path: "./migrations" },
  datasource: { url },
};

export default executionConfig;
