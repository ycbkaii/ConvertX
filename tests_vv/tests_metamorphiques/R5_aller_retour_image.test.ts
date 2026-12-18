// Test métamorphique R5 : aller-retour PNG -> JPG -> PNG avec le vrai ffmpeg
// Relation : l'image garde ses dimensions à chaque étape.
// Ignoré si ffmpeg/ffprobe ne sont pas installés.

import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { convert as convertFfmpeg } from "../../src/converters/ffmpeg";
import {
  dimensions,
  dossierTemporaire,
  ffmpegDispo,
  genererImage,
  silencerConsole,
} from "./outils";

const testDir = dossierTemporaire("R5");
silencerConsole();

describe.skipIf(!ffmpegDispo)("R5 : aller-retour PNG -> JPG -> PNG (ffmpeg)", () => {
  test.each([["320x240"], ["1x1"], ["1920x1080"], ["333x777"]])(
    "une image %s garde ses dimensions",
    async (taille) => {
      const png = join(testDir, `source-${taille}.png`);
      const jpg = join(testDir, `inter-${taille}.jpg`);
      const pngRetour = join(testDir, `retour-${taille}.png`);
      genererImage(png, taille);

      await convertFfmpeg(png, "png", "jpg", jpg);
      await convertFfmpeg(jpg, "jpg", "png", pngRetour);

      expect(dimensions(jpg)).toBe(dimensions(png));
      expect(dimensions(pngRetour)).toBe(dimensions(png));
    },
  );
});
