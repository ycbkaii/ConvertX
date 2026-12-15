// Tests d'intégration : isolation entre utilisateurs
// Bob ne doit jamais pouvoir lire, télécharger ou supprimer un job d'Alice,
// même en connaissant son identifiant de job.

import { beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { jwt } from "@elysiajs/jwt";
import { Elysia } from "elysia";
import {
  ALICE,
  BOB,
  creerJob,
  demarrerApplication,
  dossierSortie,
  preparerEnvironnement,
} from "./outils";

const db = await preparerEnvironnement("isolation");
const { requete } = await demarrerApplication();

const SECRET = "donnees-confidentielles-alice";

let jobAlice: number;
let jobBob: number;

beforeEach(() => {
  jobAlice = creerJob(db, ALICE, { fichiers: { "secret.pdf": SECRET } });
  jobBob = creerJob(db, BOB, { fichiers: { "bob.pdf": "fichier de bob" } });
});

function jobExiste(jobId: number): boolean {
  return db.query("SELECT id FROM jobs WHERE id = ?").get(jobId) !== null;
}

describe("Isolation entre utilisateurs", () => {
  // Test témoin : sans lui, les tests suivants pourraient passer parce que la route ne marche pas du tout
  test("témoin : Alice peut télécharger son propre fichier", async () => {
    const reponse = await requete("GET", `/download/${ALICE}/${jobAlice}/secret.pdf`, {
      userId: ALICE,
    });

    expect(reponse.status).toBe(200);
    expect(await reponse.text()).toBe(SECRET);
  });

  describe("Bob essaie d'accéder au job d'Alice", () => {
    test("téléchargement avec l'identifiant d'Alice dans l'URL : refusé", async () => {
      const reponse = await requete("GET", `/download/${ALICE}/${jobAlice}/secret.pdf`, {
        userId: BOB,
      });

      expect(reponse.status).toBe(302);
      expect(await reponse.text()).not.toContain(SECRET);
    });

    test("téléchargement avec son propre identifiant dans l'URL : refusé", async () => {
      const reponse = await requete("GET", `/download/${BOB}/${jobAlice}/secret.pdf`, {
        userId: BOB,
      });

      expect(reponse.status).toBe(302);
      expect(await reponse.text()).not.toContain(SECRET);
    });

    test("path traversal depuis son propre job : refusé", async () => {
      const nomPiege = encodeURIComponent(`../../${ALICE}/${jobAlice}/secret.pdf`);
      const reponse = await requete("GET", `/download/${BOB}/${jobBob}/${nomPiege}`, {
        userId: BOB,
      });

      expect(reponse.status).toBe(404);
      expect(await reponse.text()).not.toContain(SECRET);
    });

    test("archive : refusée", async () => {
      const reponse = await requete("GET", `/archive/${jobAlice}`, { userId: BOB });

      expect(reponse.status).toBe(302);
      expect(reponse.headers.get("location")).toBe("/results");
    });

    test("page de résultats : 404", async () => {
      const reponse = await requete("GET", `/results/${jobAlice}`, { userId: BOB });

      expect(reponse.status).toBe(404);
    });

    test("suppression : refusée, le job et ses fichiers restent", async () => {
      const reponse = await requete("POST", `/delete/${jobAlice}`, { userId: BOB });

      expect(reponse.status).toBe(302);
      expect(jobExiste(jobAlice)).toBe(true);
      expect(existsSync(`${dossierSortie(ALICE, jobAlice)}/secret.pdf`)).toBe(true);
    });

    test("suppression multiple : le job d'Alice est en échec, celui de Bob supprimé", async () => {
      const reponse = await requete("POST", "/delete-multiple", {
        userId: BOB,
        json: { jobIds: [String(jobAlice), String(jobBob)] },
      });
      const resultat = (await reponse.json()) as { deleted: number; failed: number };

      expect(resultat.deleted).toBe(1);
      expect(resultat.failed).toBe(1);
      expect(jobExiste(jobAlice)).toBe(true);
      expect(jobExiste(jobBob)).toBe(false);
    });
  });

  describe("jeton d'authentification invalide", () => {
    test("jeton signé avec un autre secret : 401", async () => {
      const faussaire = new Elysia()
        .use(jwt({ name: "jwt", secret: "secret-devine-par-un-attaquant" }))
        .get("/", ({ jwt }) => jwt.sign({ id: String(ALICE) }));
      const fauxJeton = await (await faussaire.handle(new Request("http://localhost/"))).text();

      const reponse = await requete("GET", `/download/${ALICE}/${jobAlice}/secret.pdf`, {
        jeton: fauxJeton,
      });

      expect(reponse.status).toBe(401);
    });

    test("jeton modifié à la main : 401", async () => {
      const { jeton } = await demarrerApplication();
      const vrai = await jeton(BOB);
      const [entete, , signature] = vrai.split(".");
      const charge = Buffer.from(JSON.stringify({ id: String(ALICE) })).toString("base64url");

      const reponse = await requete("GET", `/download/${ALICE}/${jobAlice}/secret.pdf`, {
        jeton: `${entete}.${charge}.${signature}`,
      });

      expect(reponse.status).toBe(401);
    });
  });
});
