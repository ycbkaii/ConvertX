// Test métamorphique R4 : écrire une même extension de plusieurs façons
// Relation : jpg / jpeg / JPG / jfif... proposent exactement les mêmes conversions.

import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { dossierTemporaire } from "./outils";

// main.ts ouvre la base au chargement : on la redirige AVANT de l'importer
process.env.DB_PATH = join(dossierTemporaire("R4"), "test.sqlite");
const { getPossibleTargets } = await import("../../src/converters/main");

describe("R4 : variantes d'écriture d'une même extension", () => {
  test.each([
    ["jpg", "jpeg"],
    ["JPG", "jpeg"],
    ["jfif", "jpeg"],
    ["htm", "html"],
    ["HTML", "html"],
    ["md", "markdown"],
    ["tex", "latex"],
  ])("%s propose les mêmes conversions que %s", (variante, reference) => {
    const cibles = getPossibleTargets(reference);
    expect(Object.keys(cibles).length).toBeGreaterThan(0);
    expect(getPossibleTargets(variante)).toEqual(cibles);
  });
});
