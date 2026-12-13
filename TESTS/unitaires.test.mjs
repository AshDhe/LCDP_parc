import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import vm from "node:vm";

// Tests ciblés sur les fonctions réelles du module d'accueil PARC.
const racine = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const code = readFileSync(resolve(racine, "ESPACE-PARC/accueil-parc.js"), "utf8");

function chargerPresentation() {
  const debut = code.indexOf("  function presenterCompte(d) {");
  const fin = code.indexOf("  async function afficherMenuEtParcs()", debut);
  assert.ok(debut >= 0 && fin > debut, "Présentation de compte PARC introuvable");
  const message = { textContent: "" };
  const statut = { textContent: "" };
  const contexte = {
    document: {
      getElementById(id) {
        return { "message-accueil-membre": message, "mention-statut-membre": statut }[id] ?? null;
      }
    }
  };
  vm.runInNewContext(code.slice(debut, fin) + "\nglobalThis.presenter = presenterCompte;", contexte);
  return { presenter: contexte.presenter, message, statut };
}

function chargerConstructionUrl() {
  const ligne = code.split(/\r?\n/).find(l => l.trim().startsWith("const construireUrl = "));
  assert.ok(ligne, "Constructeur d'URL PARC introuvable");
  const contexte = {};
  vm.runInNewContext(ligne + "\nglobalThis.construire = construireUrl;", contexte);
  return contexte.construire;
}

test("PARC : la présentation privilégie le prénom du responsable", () => {
  const { presenter, message, statut } = chargerPresentation();
  presenter({ prenomresp: "  Camille  ", prenom: "Autre" });
  assert.equal(message.textContent, "Bonjour Camille");
  assert.equal(statut.textContent, "ESPACE PARC");
});

test("PARC : le prénom de repli et le compte sans prénom sont traités", () => {
  const { presenter, message } = chargerPresentation();
  presenter({ prenom: "Alex" });
  assert.equal(message.textContent, "Bonjour Alex");
  presenter({});
  assert.equal(message.textContent, "Bonjour");
});

test("PARC : le prénom affiché est limité à 60 caractères", () => {
  const { presenter, message } = chargerPresentation();
  presenter({ prenomresp: "A".repeat(90) });
  assert.equal(message.textContent, "Bonjour " + "A".repeat(60));
});

test("PARC : les URL sont assemblées sans doubles séparateurs", () => {
  const url = chargerConstructionUrl();
  assert.equal(url("https://parc.example///", "//ESPACE-PARC/accueil-parc.html"), "https://parc.example/ESPACE-PARC/accueil-parc.html");
  assert.equal(url("", "ESPACE-PARC/accueil-parc.html"), "/ESPACE-PARC/accueil-parc.html");
});
