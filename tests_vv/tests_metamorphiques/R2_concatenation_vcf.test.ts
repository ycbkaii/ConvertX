// Test métamorphique R2 : concaténer deux .vcf
// Relation : les contacts extraits sont l'union des contacts de chaque fichier.

import { describe, expect, test } from "bun:test";
import { parseVCF } from "../../src/converters/vcf";
import { alice, bob, chloe, david, emma } from "./outils";

describe("R2 : concaténer deux .vcf", () => {
  test("les contacts extraits sont l'union des contacts de chaque fichier", () => {
    const fichierA = [alice, bob].join("");
    const fichierB = [chloe, david, emma].join("");

    const separes = [...parseVCF(fichierA), ...parseVCF(fichierB)];
    const concatenes = parseVCF(fichierA + fichierB);

    expect(concatenes).toEqual(separes);
  });

  test("concaténer un fichier vide ne change rien", () => {
    const fichier = [alice, bob].join("");
    expect(parseVCF(fichier + "")).toEqual(parseVCF(fichier));
    expect(parseVCF("" + fichier)).toEqual(parseVCF(fichier));
  });
});
