// Utilitaires partagés par les tests métamorphiques

import { afterAll, beforeAll, spyOn } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ---------------------------------------------------------------------------
// Environnement de test
// ---------------------------------------------------------------------------

/** Crée un dossier temporaire propre au fichier de test, supprimé à la fin. */
export function dossierTemporaire(nom: string): string {
  const dossier = join(tmpdir(), `convertx-tests-vv-${nom}`);
  rmSync(dossier, { recursive: true, force: true });
  mkdirSync(dossier, { recursive: true });
  afterAll(() => rmSync(dossier, { recursive: true, force: true }));
  return dossier;
}

/** Fait taire console.log / console.error pendant les tests (ffmpeg écrit beaucoup sur stderr). */
export function silencerConsole(): void {
  let logSpy: ReturnType<typeof spyOn>;
  let errorSpy: ReturnType<typeof spyOn>;
  beforeAll(() => {
    logSpy = spyOn(console, "log").mockImplementation(() => {});
    errorSpy = spyOn(console, "error").mockImplementation(() => {});
  });
  afterAll(() => {
    logSpy.mockRestore();
    errorSpy.mockRestore();
  });
}

// ---------------------------------------------------------------------------
// VCF / CSV
// ---------------------------------------------------------------------------

export function vcard(champs: Record<string, string>): string {
  const lignes = Object.entries(champs).map(([cle, valeur]) => `${cle}:${valeur}`);
  return ["BEGIN:VCARD", "VERSION:3.0", ...lignes, "END:VCARD", ""].join("\n");
}

/** Permutation déterministe (rotation + inversion) pour que les tests soient reproductibles. */
export function permuter<T>(tab: T[]): T[] {
  return [...tab.slice(1), tab[0] as T].reverse();
}

/** Colonnes du CSV, triées. */
export function enTete(csv: string): string[] {
  return (csv.split("\n")[0] ?? "").split(",").sort();
}

/** Lignes de données du CSV, triées. */
export function lignesTriees(csv: string): string[] {
  return csv.split("\n").slice(1).sort();
}

// Contacts qui ont tous les mêmes champs
export const alice = vcard({ FN: "Alice Martin", N: "Martin;Alice", EMAIL: "alice@exemple.fr" });
export const bob = vcard({ FN: "Bob Durand", N: "Durand;Bob", EMAIL: "bob@exemple.fr" });
export const chloe = vcard({ FN: "Chloé Petit", N: "Petit;Chloé", EMAIL: "chloe@exemple.fr" });

// Contacts aux champs différents (David n'a pas d'email, Emma a un téléphone en plus)
export const david = vcard({ FN: "David Leroy" });
export const emma = vcard({ FN: "Emma Roux", EMAIL: "emma@exemple.fr", TEL: "0600000000" });

// ---------------------------------------------------------------------------
// ffmpeg / ffprobe
// ---------------------------------------------------------------------------

export const ffmpegDispo = Bun.which("ffmpeg") !== null && Bun.which("ffprobe") !== null;

/** Génère une image de test (mire) de la taille donnée, ex. "320x240". */
export function genererImage(chemin: string, taille: string): void {
  execFileSync("ffmpeg", [
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    `testsrc=size=${taille}:duration=1`,
    "-frames:v",
    "1",
    chemin,
  ]);
}

/** Génère un son de test (sinusoïde 440 Hz) de la durée donnée en secondes. */
export function genererSon(chemin: string, secondes: number): void {
  execFileSync("ffmpeg", [
    "-y",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=440:duration=${secondes}`,
    chemin,
  ]);
}

function ffprobe(fichier: string, entrees: string, flux?: string): string {
  const args = ["-v", "error"];
  if (flux) args.push("-select_streams", flux);
  args.push("-show_entries", entrees, "-of", "default=nw=1:nk=1", fichier);
  return execFileSync("ffprobe", args).toString().trim();
}

/** Dimensions de la première piste vidéo/image, au format "LxH". */
export function dimensions(fichier: string): string {
  return ffprobe(fichier, "stream=width,height", "v:0").split("\n").join("x");
}

/** Durée du fichier en secondes. */
export function duree(fichier: string): number {
  return Number(ffprobe(fichier, "format=duration"));
}
