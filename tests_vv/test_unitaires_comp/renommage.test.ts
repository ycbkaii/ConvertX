// Tests unitaires : calcul du nom du fichier de sortie dans handleConvert
// (src/converters/main.ts, ligne ~187)
//
// Principe : on appelle handleConvert avec un nom de convertisseur inexistant.
// Aucune conversion n'a lieu, mais handleConvert enregistre quand même en base
// le nom de sortie qu'il a calculé (table file_names, colonne output_file_name).
// On isole ainsi la logique de renommage, sans outil externe ni vrai fichier.

import { mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Base de test isolée, définie AVANT l'import du module (sinon ./data/mydb.sqlite est utilisée)
const testDir = join(tmpdir(), "convertx-tests-vv-renommage");
rmSync(testDir, { recursive: true, force: true });
mkdirSync(testDir, { recursive: true });
process.env.DB_PATH = join(testDir, "test.sqlite");

import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import type { Cookie } from "elysia";

const { handleConvert } = await import("../../src/converters/main");
const db = (await import("../../src/db/db")).default;

const uploadsDir = join(testDir, "uploads") + "/";
const outputDir = join(testDir, "output") + "/";

let logSpy: ReturnType<typeof spyOn>;

beforeAll(() => {
  mkdirSync(uploadsDir, { recursive: true });
  // handleConvert lit le dossier de sortie (readdirSync) : il doit exister
  mkdirSync(outputDir, { recursive: true });
  // mainConverter logge "No available converter..." à chaque appel : on le fait taire
  logSpy = spyOn(console, "log").mockImplementation(() => {});
});

afterAll(() => {
  logSpy.mockRestore();
  rmSync(testDir, { recursive: true, force: true });
});

let prochainJobId = 900_000;

/** Renvoie le nom de sortie calculé par handleConvert pour `fileName` converti en `convertTo`. */
async function nomDeSortie(fileName: string, convertTo: string): Promise<string | undefined> {
  const jobId = String(prochainJobId++);
  const cookie = { value: jobId } as Cookie<string | undefined>;

  await handleConvert([fileName], uploadsDir, outputDir, convertTo, "convertisseur-inexistant", cookie);

  const row = db
    .query("SELECT output_file_name FROM file_names WHERE job_id = ?")
    .get(jobId) as { output_file_name: string } | null;
  return row?.output_file_name;
}

describe("handleConvert : renommage du fichier de sortie", () => {
  describe("cas nominaux", () => {
    test.each([
      ["photo.png", "pdf", "photo.pdf"],
      ["rapport.docx", "odt", "rapport.odt"],
      ["video.mkv", "mp4", "video.mp4"],
    ])("%s converti en %s donne %s", async (entree, cible, attendu) => {
      expect(await nomDeSortie(entree, cible)).toBe(attendu);
    });
  });

  describe("extension de sortie normalisée (normalizeOutputFiletype)", () => {
    test.each([
      ["photo.png", "jpeg", "photo.jpg"],
      ["cours.md", "latex", "cours.tex"],
      ["notes.html", "markdown_strict", "notes.md"],
      ["scene.obj", "glb2", "scene.glb"],
      ["modele.obj", "stlb", "modele.stl"],
    ])("%s converti en %s donne %s", async (entree, cible, attendu) => {
      expect(await nomDeSortie(entree, cible)).toBe(attendu);
    });
  });

  describe("cas limites sur le nom", () => {
    test("fichier sans extension : l'extension est ajoutée", async () => {
      expect(await nomDeSortie("README", "pdf")).toBe("README.pdf");
    });

    test("double extension : seule la dernière est remplacée", async () => {
      expect(await nomDeSortie("archive.tar.gz", "zip")).toBe("archive.tar.zip");
    });

    test("extension répétée dans le nom : seule la dernière occurrence est remplacée", async () => {
      expect(await nomDeSortie("png.png", "pdf")).toBe("png.pdf");
      expect(await nomDeSortie("clip.mp4.mp4", "mp3")).toBe("clip.mp4.mp3");
    });

    test("extension en majuscules : remplacée par l'extension cible en minuscules", async () => {
      expect(await nomDeSortie("Photo.PNG", "jpeg")).toBe("Photo.jpg");
    });

    test("nom contenant des espaces et des accents : conservé", async () => {
      expect(await nomDeSortie("été 2024 vacances.png", "webp")).toBe("été 2024 vacances.webp");
    });

    test("la conversion vers le même format garde le même nom", async () => {
      expect(await nomDeSortie("image.png", "png")).toBe("image.png");
    });
  });

  // BUG : l'extension est insérée telle quelle dans new RegExp(...) sans être échappée.
  // ils sont marqués `test.failing` car le
  // code actuel ne le respecte pas
  describe("BUG : extension contenant des caractères spéciaux de regex", () => {
    test.failing("notes.c++ converti en pdf donne notes.pdf (regex invalide : 'nothing to repeat')", async () => {
      expect(await nomDeSortie("notes.c++", "pdf")).toBe("notes.pdf");
    });

    test.failing("photo.( converti en pdf donne photo.pdf (regex invalide : 'missing )')", async () => {
      expect(await nomDeSortie("photo.(", "pdf")).toBe("photo.pdf");
    });

    test.failing("image.[ converti en pdf donne image.pdf (regex invalide)", async () => {
      expect(await nomDeSortie("image.[", "pdf")).toBe("image.pdf");
    });

    test.failing("fichier.b{2} converti en pdf donne fichier.pdf (quantificateur interprété)", async () => {
      expect(await nomDeSortie("fichier.b{2}", "pdf")).toBe("fichier.pdf");
    });
  });
});
