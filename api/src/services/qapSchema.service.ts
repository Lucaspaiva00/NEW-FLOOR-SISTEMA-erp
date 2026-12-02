import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import prisma from "../prisma";

export async function garantirSchemaQap() {
  const diretorio = path.join(process.cwd(), "prisma", "migrations");
  const migracoes = (await readdir(diretorio))
    .filter((nome) => /^\d{14}_qap_/.test(nome))
    .sort();

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(2146771201)`;
    for (const migracao of migracoes) {
      const sql = await readFile(path.join(diretorio, migracao, "migration.sql"), "utf8");
      for (const comando of sql.split(";").map((trecho) => trecho.trim()).filter(Boolean)) {
        await tx.$executeRawUnsafe(comando);
      }
    }
  }, { timeout: 30000 });
}
