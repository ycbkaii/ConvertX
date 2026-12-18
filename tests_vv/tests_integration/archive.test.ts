// Tests d'intégration : téléchargement de l'archive d'un job (GET /archive/:jobId)
// On passe par la vraie route : base SQLite, fichiers sur le disque, création du .tar.

import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ALICE,
  creerJob,
  demarrerApplication,
  dossierSortie,
  preparerEnvironnement,
} from "./outils";

const db = await preparerEnvironnement("archive");
const { requete } = await demarrerApplication();

/** Écrit l'archive reçue dans un fichier temporaire et renvoie la liste de son contenu. */
async function contenuArchive(reponse: Response): Promise<string[]> {
  const chemin = join(tmpdir(), `convertx-tests-vv-archive-${Date.now()}.tar`);
  writeFileSync(chemin, new Uint8Array(await reponse.arrayBuffer()));
  try {
    return execFileSync("tar", ["-tf", chemin])
      .toString()
      .split("\n")
      .filter((ligne) => ligne && !ligne.endsWith("/")) // on ne garde que les fichiers
      .map((ligne) => ligne.replace(/^\.\//, ""))
      .sort();
  } finally {
    rmSync(chemin, { force: true });
  }
}

describe("Archive d'un job", () => {
  test("contient exactement les fichiers convertis du job", async () => {
    const jobId = creerJob(db, ALICE, {
      fichiers: { "photo.jpg": "image", "rapport.pdf": "document", "notes.md": "texte" },
    });

    const reponse = await requete("GET", `/archive/${jobId}`, { userId: ALICE });

    expect(reponse.status).toBe(200);
    expect(await contenuArchive(reponse)).toEqual(["notes.md", "photo.jpg", "rapport.pdf"]);
  });

  test("le contenu des fichiers est préservé dans l'archive", async () => {
    const jobId = creerJob(db, ALICE, { fichiers: { "data.csv": "a,b\n1,2\n" } });

    const reponse = await requete("GET", `/archive/${jobId}`, { userId: ALICE });
    const chemin = join(tmpdir(), `convertx-tests-vv-archive-contenu.tar`);
    writeFileSync(chemin, new Uint8Array(await reponse.arrayBuffer()));
    const contenu = execFileSync("tar", ["-xOf", chemin, "./data.csv"]).toString();
    rmSync(chemin, { force: true });

    expect(contenu).toBe("a,b\n1,2\n");
  });

  test("l'archive est créée dans le dossier de sortie du job", async () => {
    const jobId = creerJob(db, ALICE);

    await requete("GET", `/archive/${jobId}`, { userId: ALICE });

    expect(existsSync(`${dossierSortie(ALICE, jobId)}/converted_files_${jobId}.tar`)).toBe(true);
  });

  test("redemander l'archive ne l'inclut pas dans elle-même", async () => {
    const jobId = creerJob(db, ALICE, { fichiers: { "a.pdf": "A", "b.pdf": "B" } });

    const premiere = await contenuArchive(
      await requete("GET", `/archive/${jobId}`, { userId: ALICE }),
    );
    const seconde = await contenuArchive(
      await requete("GET", `/archive/${jobId}`, { userId: ALICE }),
    );

    expect(seconde).toEqual(premiere);
    expect(seconde.some((f) => f.endsWith(".tar"))).toBe(false);
  });

  test("job inexistant : redirection vers /results", async () => {
    const reponse = await requete("GET", "/archive/123456789", { userId: ALICE });

    expect(reponse.status).toBe(302);
    expect(reponse.headers.get("location")).toBe("/results");
  });

  test("sans être connecté : 401", async () => {
    const jobId = creerJob(db, ALICE);

    const reponse = await requete("GET", `/archive/${jobId}`);

    expect(reponse.status).toBe(401);
  });
});
