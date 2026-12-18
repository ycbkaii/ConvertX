// Test métamorphique R1 : permuter les contacts d'un .vcf
// Relation : le CSV produit a les mêmes colonnes et les mêmes lignes (dans l'ordre permuté).

import { describe, expect, test } from "bun:test";
import { parseVCF, toCSV } from "../../src/converters/vcf";
import { alice, bob, chloe, david, emma, enTete, lignesTriees, permuter } from "./outils";

describe("R1 : permuter les contacts d'un .vcf", () => {
  test("contacts aux mêmes champs : mêmes colonnes et mêmes lignes", () => {
    const contacts = [alice, bob, chloe];
    const csvSource = toCSV(parseVCF(contacts.join("")));
    const csvPermute = toCSV(parseVCF(permuter(contacts).join("")));

    expect(enTete(csvPermute)).toEqual(enTete(csvSource));
    expect(lignesTriees(csvPermute)).toEqual(lignesTriees(csvSource));
  });

  // BUG : toCSV construit les colonnes à partir du PREMIER contact uniquement.
  // Si David (sans email) est en premier, l'email et le téléphone d'Emma disparaissent.
  // Le test décrit le comportement attendu ; `test.failing` car le code actuel ne le respecte pas.
  test.failing("contacts aux champs différents : les colonnes ne dépendent pas de l'ordre", () => {
    const csvSource = toCSV(parseVCF([david, emma].join("")));
    const csvPermute = toCSV(parseVCF([emma, david].join("")));

    expect(enTete(csvSource)).toEqual(enTete(csvPermute));
  });
});
