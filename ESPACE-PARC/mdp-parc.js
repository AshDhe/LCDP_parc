(() => {
  "use strict";
  const form=document.getElementById("formulaire-mdp-parc"), password=document.getElementById("password"), status=document.getElementById("statut"), submit=document.getElementById("envoyer");
  const fragment=new URLSearchParams(location.hash.slice(1)), query=new URLSearchParams(location.search);
  const mode=fragment.get("mode")||query.get("mode"), token=fragment.get("token")||query.get("token");
  const cfg=window.SITE_CONFIG||{};
  document.querySelectorAll("[data-lcdp-objet-src]").forEach(el=>{
    const chemin=el.dataset.lcdpObjetSrc;
    el.src=typeof cfg.objetUrl==="function"?cfg.objetUrl(chemin):String(cfg.objetBaseUrl||cfg.OBJET_BASE||"https://lacleduparc.fr/OBJET").replace(/\/+$/,"")+chemin;
  });
  const unique=document.getElementById("unikuser");
  function etatBouton(enCours){
    submit.disabled=enCours;
    submit.classList.toggle("is-loading",enCours);
    submit.setAttribute("aria-label",enCours?"Validation en cours":"Valider avec La Clé du Parc");
  }
  const worker=cfg.workerMdptokenzParcUrl||cfg.WORKER_MDPTOKENZ_PARC_URL||"https://mdptokenz-parc-api.lacleduparc.fr";
  const sessionApi=String(cfg.workerConnexionParcUrl||cfg.WORKER_CONNEXION_PARC_URL||"https://connexion-parc-api.lacleduparc.fr").replace(/\/+$/,"");
  const connexion=typeof cfg.publicUrl==="function"?cfg.publicUrl("/ESPACE-PUBLIC/connexion-parc.html"):"https://lacleduparc.fr/ESPACE-PUBLIC/connexion-parc.html";
  const accueil=typeof cfg.parcUrl==="function"?cfg.parcUrl("/ESPACE-PARC/accueil-parc.html"):"https://parc.lacleduparc.fr/ESPACE-PARC/accueil-parc.html";
  const valide=["create","reset"].includes(mode)&&typeof token==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token);
  if(!valide){submit.disabled=true;password.disabled=true;unique.disabled=true;status.textContent="Lien invalide ou absent. Rouvrez votre invitation depuis votre messagerie ou demandez un nouveau lien à La Clé du Parc.";}
  // Conserver le jeton dans le fragment jusqu'à la confirmation serveur.
  // Le fragment n'est pas transmis dans les requêtes HTTP ni dans le Referer.
  if(valide&&query.has("token")){
    query.delete("token");query.delete("mode");
    const reste=query.toString();
    history.replaceState(null,"",location.pathname+(reste?"?"+reste:"")+"#"+new URLSearchParams({mode,token}).toString());
  }
  document.getElementById("titre-mode").textContent=mode==="reset"?"Mise à jour du mot de passe":"Créer votre mot de passe";
  document.getElementById("afficher").addEventListener("change",e=>password.type=e.target.checked?"text":"password");
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(!valide||submit.disabled)return;
    if(!password.value.trim()||password.value.length<10||password.value.length>256){status.textContent="Le mot de passe doit contenir de 10 à 256 caractères.";password.focus();return;}
    if(!unique.checked){status.textContent="Vous devez confirmer être l’unique utilisateur du mot de passe.";unique.focus();return;}
    etatBouton(true);status.textContent="Enregistrement en cours…";
    let enregistre=false;
    try{
      const r=await fetch(worker,{method:"POST",credentials:"include",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"write-mdp",token,mode,password:password.value,unikuser:true}),signal:AbortSignal.timeout(25000)});
      const d=await r.json().catch(()=>null);
      if(!r.ok||d?.success!==true)throw Error(d?.message||"Opération impossible.");
      enregistre=true;password.value="";
      try{history.replaceState(null,"",location.pathname+location.search);}catch{}
      if(mode==="create"){
        if(d.session!==true)throw Error("Mot de passe enregistré, mais la session n’est pas confirmée.");
        const controle=await fetch(sessionApi+"/session",{credentials:"include",cache:"no-store",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});
        const etat=await controle.json().catch(()=>null);
        if(!controle.ok||etat?.success!==true||!(etat.idresp||etat.id)||etat.connected===false)throw Error("Mot de passe enregistré, mais la session n’est pas confirmée.");
        status.textContent="Votre mot de passe est enregistré.";
        location.replace(accueil);
      }else{
        status.textContent="Votre mot de passe est enregistré.";
        location.replace(connexion);
      }
    }catch(ex){
      status.textContent=ex.message||"Opération impossible.";
      if(enregistre){const lien=document.createElement("a");lien.href=connexion;lien.textContent="Accéder à la page de connexion";status.append(document.createElement("br"),lien);}
      else etatBouton(false);
      if(enregistre)submit.classList.remove("is-loading");
    }
  });
})();
