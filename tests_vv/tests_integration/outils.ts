// Utilitaires partagés par les tests d'intégration
//
// Les pages de ConvertX importent src/index.tsx, qui au chargement :
//   - ouvre la base (DB_PATH), lance le serveur (PORT) et la suppression automatique (clearJobs).
// On doit donc régler l'environnement AVANT tout import du code source, d'où les imports
// dynamiques (await import) dans les fonctions ci-dessous.
//
// Les dossiers de fichiers sont codés en dur dans src/index.tsx (./data/uploads et ./data/output).
// On utilise des identifiants d'utilisateurs très grands (990001...) pour ne jamais toucher
// aux données réelles, et on les supprime à la fin.

import type { Database } from "bun:sqlite";
import { afterAll, spyOn } from "bun:test";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Elysia } from "elysia";

export const UPLOADS_DIR = "./data/uploads/";
export const OUTPUT_DIR = "./data/output/";

export const ALICE = 990001;
export const BOB = 990002;

const HEURE = 60 * 60 * 1000;

/** Date ISO située `heures` heures dans le passé. */
export function ilYa(heures: number): string {
  return new Date(Date.now() - heures * HEURE).toISOString();
}

export function dossierSortie(userId: number, jobId: number): string {
  return `${OUTPUT_DIR}${userId}/${jobId}`;
}

export function dossierUpload(userId: number, jobId: number): string {
  return `${UPLOADS_DIR}${userId}/${jobId}`;
}

/**
 * Étape 1 : règle l'environnement, ouvre une base de test isolée et crée les utilisateurs.
 * Doit être appelée avant `demarrerApplication`.
 */
export async function preparerEnvironnement(
  nom: string,
  env: Record<string, string> = {},
): Promise<Database> {
  const dossier = join(tmpdir(), `convertx-tests-vv-integration-${nom}`);
  rmSync(dossier, { recursive: true, force: true });
  mkdirSync(dossier, { recursive: true });

  process.env.DB_PATH = join(dossier, "test.sqlite");
  process.env.JWT_SECRET = "secret-de-test-vv";
  process.env.PORT = "0"; // port libre au hasard : pas de conflit avec un ConvertX déjà lancé
  Object.assign(process.env, env);

  // index.tsx affiche les versions des outils et un message de démarrage : on les fait taire
  const logSpy = spyOn(console, "log").mockImplementation(() => {});
  const errorSpy = spyOn(console, "error").mockImplementation(() => {});
  const warnSpy = spyOn(console, "warn").mockImplementation(() => {});

  afterAll(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
    for (const id of [ALICE, BOB]) {
      rmSync(`${OUTPUT_DIR}${id}`, { recursive: true, force: true });
      rmSync(`${UPLOADS_DIR}${id}`, { recursive: true, force: true });
    }
    rmSync(dossier, { recursive: true, force: true });
  });

  const db = (await import("../../src/db/db")).default;
  for (const id of [ALICE, BOB]) {
    db.query("INSERT OR IGNORE INTO users (id, email, password) VALUES (?, ?, ?)").run(
      id,
      `user${id}@test.fr`,
      "hash-factice",
    );
  }
  return db;
}

/**
 * Crée un job terminé pour `userId`, avec ses fichiers convertis sur le disque
 * (./data/output/<user>/<job>/) et un fichier uploadé (./data/uploads/<user>/<job>/).
 */
export function creerJob(
  db: Database,
  userId: number,
  options: { date?: string; fichiers?: Record<string, string> } = {},
): number {
  const date = options.date ?? new Date().toISOString();
  const fichiers = options.fichiers ?? { "resultat.pdf": "contenu converti" };

  const { id } = db
    .query(
      "INSERT INTO jobs (user_id, date_created, status, num_files) VALUES (?, ?, 'completed', ?) RETURNING id",
    )
    .get(userId, date, Object.keys(fichiers).length) as { id: number };

  mkdirSync(dossierSortie(userId, id), { recursive: true });
  mkdirSync(dossierUpload(userId, id), { recursive: true });
  writeFileSync(`${dossierUpload(userId, id)}/source.txt`, "fichier d'origine");

  for (const [nom, contenu] of Object.entries(fichiers)) {
    writeFileSync(`${dossierSortie(userId, id)}/${nom}`, contenu);
    db.query(
      "INSERT INTO file_names (job_id, file_name, output_file_name, status) VALUES (?, 'source.txt', ?, 'Done')",
    ).run(id, nom);
  }
  return id;
}

export interface Application {
  /** Envoie une requête HTTP à l'application, en tant que `userId` (ou sans être connecté). */
  requete(
    methode: "GET" | "POST",
    chemin: string,
    options?: { userId?: number; jeton?: string; json?: unknown },
  ): Promise<Response>;
  /** Jeton JWT valide pour `userId`. */
  jeton(userId: number): Promise<string>;
}

/**
 * Étape 2 : charge les vraies routes de ConvertX (ce qui charge aussi src/index.tsx,
 * et donc lance la suppression automatique) et renvoie de quoi leur envoyer des requêtes.
 */
export async function demarrerApplication(): Promise<Application> {
  // index.tsx en premier : les pages l'importent (import circulaire), le charger d'abord
  // évite l'erreur "Cannot access 'download' before initialization"
  await import("../../src/index");
  const { userService } = await import("../../src/services/user");
  const { download } = await import("../../src/pages/download");
  const { deleteJob } = await import("../../src/pages/deleteJob");
  const { results } = await import("../../src/pages/results");

  const app = new Elysia().use(download).use(deleteJob).use(results);

  // Petite route de test qui signe un jeton avec le même secret que l'application
  const fabriqueJetons = new Elysia()
    .use(userService)
    .get("/jeton/:id", ({ jwt, params }) => jwt.sign({ id: params.id }));

  const jeton = async (userId: number) =>
    (await fabriqueJetons.handle(new Request(`http://localhost/jeton/${userId}`))).text();

  const requete: Application["requete"] = async (methode, chemin, options = {}) => {
    const headers: Record<string, string> = { accept: "application/json" };
    const auth = options.jeton ?? (options.userId ? await jeton(options.userId) : undefined);
    if (auth) headers.cookie = `auth=${auth}`;

    let body: string | undefined;
    if (options.json !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(options.json);
    }

    return app.handle(new Request(`http://localhost${chemin}`, { method: methode, headers, body }));
  };

  return { requete, jeton };
}
