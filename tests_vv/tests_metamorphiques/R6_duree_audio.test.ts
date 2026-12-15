// Test métamorphique R6 : convertir un audio dans un autre format avec le vrai ffmpeg
// Relation : la durée est conservée (à une petite tolérance près).
// Ignoré si ffmpeg/ffprobe ne sont pas installés.

import { beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { convert as convertFfmpeg } from "../../src/converters/ffmpeg";
import { dossierTemporaire, duree, ffmpegDispo, genererSon, silencerConsole } from "./outils";

const testDir = dossierTemporaire("R6");
silencerConsole();

const TOLERANCE = 0.15; // secondes : certains formats (mp3) ajoutent un peu de remplissage

describe.skipIf(!ffmpegDispo)("R6 : convertir un audio conserve sa durée (ffmpeg)", () => {
  const wav = join(testDir, "source.wav");
  let dureeSource: number;

  beforeAll(() => {
    genererSon(wav, 3);
    dureeSource = duree(wav);
  });

  test.each([["mp3"], ["ogg"], ["flac"], ["m4a"], ["aac"]])(
    "wav -> %s : même durée",
    async (format) => {
      const sortie = join(testDir, `sortie.${format}`);
      await convertFfmpeg(wav, "wav", format, sortie);

      expect(Math.abs(duree(sortie) - dureeSource)).toBeLessThanOrEqual(TOLERANCE);
    },
  );

  test("enchaîner wav -> mp3 -> flac -> wav conserve la durée", async () => {
    const mp3 = join(testDir, "chaine.mp3");
    const flac = join(testDir, "chaine.flac");
    const wavRetour = join(testDir, "chaine.wav");

    await convertFfmpeg(wav, "wav", "mp3", mp3);
    await convertFfmpeg(mp3, "mp3", "flac", flac);
    await convertFfmpeg(flac, "flac", "wav", wavRetour);

    // Chaque étape peut ajouter un léger écart : tolérance doublée sur la chaîne complète
    expect(Math.abs(duree(wavRetour) - dureeSource)).toBeLessThanOrEqual(2 * TOLERANCE);
  });
});
