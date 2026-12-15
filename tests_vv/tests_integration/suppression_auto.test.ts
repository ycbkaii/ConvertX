// Tests d'intégration : suppression automatique des vieux jobs (clearJobs, src/index.tsx)
//
// clearJobs n'est pas exportée : elle s'exécute au chargement de src/index.tsx quand
// AUTO_DELETE_EVERY_N_HOURS > 0. On prépare donc la base et les fichiers AVANT de démarrer
// l'application, puis on vérifie ce qui reste.

import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import {
  ALICE,
  BOB,
  creerJob,
  demarrerApplication,
  dossierSortie,
  dossierUpload,
  ilYa,
  preparerEnvironnement,
} from "./outils";

const db = await preparerEnvironnement("suppression-auto", { AUTO_DELETE_EVERY_N_HOURS: "24" });

// Jobs créés avant le démarrage
const vieuxJobAlice = creerJob(db, ALICE, { date: ilYa(48) });
const vieuxJobBob = creerJob(db, BOB, { date: ilYa(25) });
const jobRecent = creerJob(db, ALICE, { date: ilYa(1) });
const jobPresqueExpire = creerJob(db, BOB, { date: ilYa(23) });

// Le démarrage lance clearJobs
await demarrerApplication();

function jobExiste(jobId: number): boolean {
  return db.query("SELECT id FROM jobs WHERE id = ?").get(jobId) !== null;
}

function nbFichiersEnBase(jobId: number): number {
  return (
    db.query("SELECT COUNT(*) AS n FROM file_names WHERE job_id = ?").get(jobId) as { n: number }
  ).n;
}

describe("Suppression automatique (AUTO_DELETE_EVERY_N_HOURS = 24)", () => {
  describe("job plus vieux que 24 h", () => {
    test("le job est supprimé de la base", () => {
      expect(jobExiste(vieuxJobAlice)).toBe(false);
    });

    test("son dossier de sortie est supprimé", () => {
      expect(existsSync(dossierSortie(ALICE, vieuxJobAlice))).toBe(false);
    });

    test("son dossier d'upload est supprimé", () => {
      expect(existsSync(dossierUpload(ALICE, vieuxJobAlice))).toBe(false);
    });

    test("les vieux jobs de tous les utilisateurs sont supprimés", () => {
      expect(jobExiste(vieuxJobBob)).toBe(false);
      expect(existsSync(dossierSortie(BOB, vieuxJobBob))).toBe(false);
    });

    // BUG : clearJobs supprime la ligne de `jobs` mais pas les lignes de `file_names`
    // qui la référencent (les clés étrangères ne sont pas activées dans SQLite).
    // La base garde donc des lignes orphelines. `test.failing` : le code actuel ne le fait pas.
    test.failing("les fichiers du job sont aussi supprimés de la table file_names", () => {
      expect(nbFichiersEnBase(vieuxJobAlice)).toBe(0);
    });
  });

  describe("job plus récent que 24 h", () => {
    test("un job d'1 h est conservé, avec ses fichiers", () => {
      expect(jobExiste(jobRecent)).toBe(true);
      expect(existsSync(dossierSortie(ALICE, jobRecent))).toBe(true);
      expect(existsSync(dossierUpload(ALICE, jobRecent))).toBe(true);
      expect(nbFichiersEnBase(jobRecent)).toBe(1);
    });

    test("un job de 23 h (juste sous la limite) est conservé", () => {
      expect(jobExiste(jobPresqueExpire)).toBe(true);
      expect(existsSync(dossierSortie(BOB, jobPresqueExpire))).toBe(true);
    });
  });
});
