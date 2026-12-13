import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import vm from "node:vm";

// Tests isolés des réponses Worker, sans appels externes et sans changer le code applicatif.
const role = "parc";
const racine = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const code = readFileSync(resolve(racine, "ESPACE-PARC/mdp-parc.js"), "utf8");
const debut = code.indexOf("  async function lireEtat(){");
const milieu = code.indexOf("  async function terminerCreation(", debut);
const fin = code.indexOf("  if(valide&&query.has(", milieu);
assert.ok(debut >= 0 && milieu > debut && fin > milieu, "Fonctions d'invitation PARC introuvables");
const fonctions = code.slice(debut, fin);

function charger(options = {}) {
  const requetes = [], redirections = [], fins = [];
  let nettoyage = 0;
  const password = { value: "mot-de-passe-de-test" };
  const status = { textContent: "" };
  const contexte = {
    valide: options.valide ?? true,
    mode: options.mode ?? "create",
    token: "11111111-2222-4333-8444-555555555555",
    worker: "https://worker.example",
    sessionApi: "https://session.example",
    connexion: "https://public.example/connexion",
    accueil: "https://parc.example/accueil",
    password, status,
    AbortSignal: { timeout: () => ({}) },
    location: { replace: url => redirections.push(url) },
    nettoyerLien: () => { nettoyage++; },
    afficherFin: etat => fins.push(etat),
    fetch: async (url, opts) => {
      requetes.push({ url, opts });
      return options.reponse ? options.reponse(url, opts) : { ok: true, json: async () => ({ success: true, etat: "valide" }) };
    }
  };
  vm.runInNewContext(fonctions + "\nglobalThis.api = { lireEtat, terminerCreation };", contexte);
  return { ...contexte.api, requetes, redirections, fins, password, status, nettoyages: () => nettoyage };
}

for (const etat of ["valide", "cree", "expire", "remplace", "invalide"]) {
  test("PARC : l'état confirmé par le service est restitué : " + etat, async () => {
    const c = charger({reponse: async () => ({ok:true,json:async()=>({success:true,etat})})});
    assert.equal(await c.lireEtat(), etat);
    assert.equal(c.requetes.length, 1);
    assert.equal(c.requetes[0].opts.credentials, "omit");
    assert.equal(JSON.parse(c.requetes[0].opts.body).action, "check-invitation");
  });
}
test("PARC : le lien invalide bloque la consultation du service", async () => {
  const c = charger({valide:false});
  assert.equal(await c.lireEtat(), "invalide");
  assert.equal(c.requetes.length, 0);
});
test("PARC : le mode reset n'utilise pas la vérification d'invitation", async () => {
  const c = charger({mode:"reset"});
  assert.equal(await c.lireEtat(), "invalide");
  assert.equal(c.requetes.length, 0);
});
test("PARC : les états inconnus ne deviennent pas des invitations valides", async () => {
  const c = charger({reponse:async()=>({ok:true,json:async()=>({success:true,etat:"autre"})})});
  assert.equal(await c.lireEtat(), "indisponible");
});
test("PARC : une réponse serveur en échec ne valide pas l'invitation", async () => {
  const c = charger({reponse:async()=>({ok:false,json:async()=>({success:true,etat:"valide"})})});
  assert.equal(await c.lireEtat(), "indisponible");
});
test("PARC : une erreur réseau ne valide pas l'invitation", async () => {
  const c = charger({reponse:async()=>{throw Error("hors ligne");}});
  assert.equal(await c.lireEtat(), "indisponible");
});
test("PARC : sans session annoncée, la création termine sur la connexion", async () => {
  const c = charger();
  await c.terminerCreation(false);
  assert.equal(c.requetes.length, 0);
  assert.deepEqual(c.redirections, ["https://public.example/connexion"]);
  assert.deepEqual(c.fins, ["cree"]);
  assert.equal(c.nettoyages(), 1);
  assert.equal(c.password.value, "");
});
test("PARC : une session authentifiée mène à l'accueil du bon rôle", async () => {
  const c = charger({reponse:async()=>({ok:true,json:async()=>({success:true,idresp:"profil-1",connected:true})})});
  await c.terminerCreation(true);
  assert.deepEqual(c.redirections, ["https://parc.example/accueil"]);
  assert.equal(c.requetes[0].url, "https://session.example/session");
  assert.equal(c.requetes[0].opts.credentials, "include");
});
test("PARC : sans identifiant de session validé, retour à la connexion", async () => {
  const c = charger({reponse:async()=>({ok:true,json:async()=>({success:true,connected:true})})});
  await c.terminerCreation(true);
  assert.deepEqual(c.redirections, ["https://public.example/connexion"]);
});
test("PARC : une session explicitement déconnectée n'ouvre pas l'accueil", async () => {
  const c = charger({reponse:async()=>({ok:true,json:async()=>({success:true,idresp:"profil-1",connected:false})})});
  await c.terminerCreation(true);
  assert.deepEqual(c.redirections, ["https://public.example/connexion"]);
});
test("PARC : une vérification de session indisponible revient à la connexion", async () => {
  const c = charger({reponse:async()=>{throw Error("réseau");}});
  await c.terminerCreation(true);
  assert.deepEqual(c.redirections, ["https://public.example/connexion"]);
});
