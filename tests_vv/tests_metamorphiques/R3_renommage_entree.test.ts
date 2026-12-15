// Test métamorphique R3 : renommer le fichier d'entrée
// Relation : le contenu du fichier converti est identique quel que soit le nom d'entrée.

import { describe, expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { convert as convertVcf } from "../../src/converters/vcf";
import { alice, bob, dossierTemporaire, emma } from "./outils";

const testDir = dossierTemporaire("R3");

describe("R3 : renommer le fichier d'entrée", () => {
  test("la conversion vcf -> csv donne le même contenu quel que soit le nom", async () => {
    const contenu = [alice, bob, emma].join("");
    const entree1 = join(testDir, "contacts.vcf");
    const entree2 = join(testDir, "Mon carnet d'adresses (copie).vcf");
    const sortie1 = join(testDir, "contacts.csv");
    const sortie2 = join(testDir, "Mon carnet d'adresses (copie).csv");
    await writeFile(entree1, contenu);
    await writeFile(entree2, contenu);

    await convertVcf(entree1, "vcf", "csv", sortie1);
    await convertVcf(entree2, "vcf", "csv", sortie2);

    expect(await readFile(sortie2, "utf-8")).toBe(await readFile(sortie1, "utf-8"));
  });
});
