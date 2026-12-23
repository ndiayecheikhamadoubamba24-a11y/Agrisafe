/** Textes de l'application. Phrases courtes, mots simples. Les autres langues reprennent les mêmes clés. */
export const fr = {
  'app.disclaimer': 'AgriSafe aide à prévenir. Ce n\'est pas un avis médical.',
  'app.loading': 'Un instant…',
  'app.dbError': 'L\'application ne peut pas ouvrir ses données. Fermez-la et ouvrez-la à nouveau.',
  'common.next': 'Continuer', 'common.back': 'Retour', 'common.yes': 'Oui', 'common.no': 'Non', 'common.unknown': 'Je ne sais pas',
  'common.save': 'Enregistrer', 'common.close': 'Fermer', 'common.listen': 'Écouter', 'common.stop': 'Arrêter', 'common.cancel': 'Annuler',
  'common.more': 'Plus', 'common.less': 'Moins', 'common.hours': '{n} h', 'common.none': 'Aucun',
  'saved.phone': 'Enregistré sur le téléphone', 'saved.sent': 'Envoyé',
  'saved.later': 'L\'envoi se fera dès qu\'il y a du réseau.',

  'level.green': 'Risque faible', 'level.orange': 'Risque modéré', 'level.red': 'Risque élevé',
  'advice.green': 'Continuez. Buvez souvent. Faites des pauses à l\'ombre.',
  'advice.orange': 'Allez doucement quand il fait chaud. Mettez vos protections.',
  'advice.red': 'Arrêtez. Mettez-vous à l\'ombre. Buvez. Demandez de l\'aide.',
  'advice.severe': 'Allez au centre de santé maintenant.',
  'reason.heat': 'Forte chaleur', 'reason.peak_sun': 'Travail en plein soleil', 'reason.product': 'Produit dangereux',
  'reason.reentry': 'Retour au champ trop tôt', 'reason.symptoms': 'Symptômes', 'reason.no_gloves': 'Pas de gants',
  'reason.no_mask': 'Pas de masque', 'reason.no_long_clothes': 'Bras ou jambes nus', 'reason.no_boots': 'Pas de bottes',

  'home.today': 'Aujourd\'hui', 'home.for': 'Pour {name}',
  'home.heatUnknown': 'La météo n\'est pas encore connue. Le risque peut être plus élevé.',
  'home.heatStale': 'La météo n\'est pas récente. Restez prudent.',
  'home.declare': 'Ma journée', 'home.symptoms': 'Je me sens mal', 'home.training': 'Apprendre', 'home.treatments': 'Traitements',
  'home.alerts': 'Alertes', 'home.urgent': 'Urgence', 'home.profile': 'Mon profil', 'home.group': 'Mon groupe',
  'home.reentry': 'Un champ traité est encore dangereux.',

  'tip.title.today': 'Conseil du jour', 'tip.title.tomorrow': 'Conseil pour demain',
  'tip.stop': 'Danger de {from} h à {to} h. Arrêtez le travail au soleil.', 'tip.avoid': 'Évitez le gros travail de {from} h à {to} h.',
  'tip.noHeat': 'Pas de forte chaleur prévue.', 'tip.heatUnknown': 'Météo inconnue. Évitez le gros travail de 11 h à 16 h.',
  'tip.water': 'Au travail, buvez un verre d\'eau toutes les 20 minutes.', 'tip.drink': 'Buvez souvent.',
  'tip.rising': 'La chaleur monte. Travaillez moins longtemps les premiers jours.', 'tip.rest': 'Faites souvent une pause à l\'ombre.',
  'tip.reentry': 'Champ traité : n\'entrez pas avant {date}.', 'tip.epi': 'La dernière fois, il manquait : {items}. Mettez tout avant de traiter.',

  'sync.title': 'Envoi', 'sync.pending': '{n} à envoyer', 'sync.allSent': 'Tout est envoyé', 'sync.signIn': 'Connectez-vous pour envoyer',
  'sync.running': 'Envoi en cours…', 'sync.now': 'Envoyer maintenant', 'sync.offline': 'Pas de réseau. Vos données sont gardées sur le téléphone.',
  'sync.error': 'L\'envoi n\'a pas marché. Le téléphone réessaiera tout seul.', 'sync.last': 'Dernier envoi : {date}',
  'sync.never': 'Rien n\'a encore été envoyé.', 'sync.rejected': 'Refusé par le serveur',
  'entity.exposure_report': 'Journée de travail', 'entity.symptom_report': 'Symptôme', 'entity.treatment': 'Traitement', 'entity.incident': 'Incident',
  'entity.module_progress': 'Module terminé', 'entity.profile': 'Profil', 'entity.consent': 'Accord', 'entity.assisted_worker': 'Nouvelle personne',

  'declare.sun': 'Combien d\'heures au champ aujourd\'hui ?', 'declare.peak': 'Combien d\'heures entre 11 h et 16 h ?',
  'declare.used': 'Avez-vous utilisé un produit de traitement ?', 'declare.which': 'Quel produit ?',
  'declare.epi': 'Que portiez-vous ?', 'declare.epiHint': 'Touchez ce que vous portiez.',
  'declare.waited': 'Avez-vous attendu avant de revenir au champ traité ?',
  'epi.gloves': 'Gants', 'epi.mask': 'Masque', 'epi.long_clothes': 'Habits longs', 'epi.boots': 'Bottes',

  'symptoms.which': 'Où avez-vous mal ?', 'symptoms.how': 'C\'est fort ?',
  'symptom.headache': 'Mal de tête', 'symptom.dizziness': 'Vertige', 'symptom.nausea': 'Nausée', 'symptom.skin': 'Peau', 'symptom.eyes': 'Yeux',
  'severity.1': 'Un peu', 'severity.2': 'Moyen', 'severity.3': 'Très fort',
  'symptoms.advice': 'Reposez-vous à l\'ombre. Buvez de l\'eau. Si ça continue, allez au centre de santé.',

  'alerts.none': 'Aucune alerte pour le moment.', 'alerts.needAccount': 'Connectez-vous et choisissez votre village pour recevoir les alertes.',
  'alerts.red.title': 'Danger : chaleur très forte', 'alerts.red.hours': 'Arrêtez le travail de {from} h à {to} h. Mettez-vous à l\'ombre. Buvez de l\'eau.',
  'alerts.orange.hours': 'La chaleur monte. Évitez le gros travail de {from} h à {to} h. Travaillez tôt. Prenez de l\'eau.',
  'alerts.red.body': 'Arrêtez le travail aux heures chaudes. Mettez-vous à l\'ombre. Buvez de l\'eau.',
  'alerts.orange.title': 'Forte chaleur', 'alerts.orange.body': 'Travaillez tôt le matin. Prenez de l\'eau. Faites des pauses à l\'ombre.',
  'alerts.past': 'Terminée', 'alerts.stale': 'Météo ancienne : restez prudent.',

  'training.done': 'Terminé', 'training.finish': 'J\'ai compris', 'training.slide': 'Écran {n} sur {total}',
  'training.download': 'Télécharger l\'audio ({size} Ko)', 'training.audioError': 'L\'audio n\'a pas pu être téléchargé.',

  'treatments.add': 'Noter un traitement', 'treatments.none': 'Aucun traitement noté.', 'treatments.wait': 'N\'entrez pas avant : {date}',
  'treatments.ok': 'Vous pouvez entrer', 'treatments.product': 'Quel produit avez-vous mis ?', 'treatments.field': 'Quel champ ? (facultatif)',
  'treatments.hours': 'Combien d\'heures attendre ?', 'treatments.hoursHint': 'C\'est écrit sur l\'étiquette. Si vous ne savez pas, gardez {n} h.',
  'treatments.now': 'Le traitement est noté pour maintenant.',

  'urgent.call': 'Appeler', 'urgent.samu': 'SAMU (urgence médicale)', 'urgent.fire': 'Pompiers', 'urgent.all': 'Secours : police, gendarmerie, pompiers',
  'urgent.centers': 'Centres de santé', 'urgent.noPhone': 'Numéro non connu', 'urgent.report': 'Signaler un incident', 'urgent.reported': 'Incident signalé',
  'urgent.reportHint': 'Appelez d\'abord les secours. Le signalement ne prévient personne.',
  'incident.poisoning': 'Intoxication', 'incident.malaise': 'Malaise', 'incident.accident': 'Accident',

  'consent.collecte.title': 'Noter vos journées', 'consent.collecte.body': 'AgriSafe note vos heures au soleil, les produits, vos protections et le lieu. Cela sert à calculer votre risque.',
  'consent.sante.title': 'Noter votre santé', 'consent.sante.body': 'Si vous avez mal, vous pouvez le noter. C\'est privé : les coopératives et les institutions ne voient jamais vos réponses à votre nom.',
  'consent.partage.title': 'Aider les autres', 'consent.partage.body': 'Vos réponses, sans votre nom, sont comptées avec celles des autres. Cela aide à protéger tous les travailleurs.',
  'consent.accept': 'J\'accepte', 'consent.refuse': 'Je refuse', 'consent.change': 'Vous pouvez changer d\'avis quand vous voulez, dans « Mon profil ».',
  'consent.needCollecte': 'Pour noter une journée, il faut votre accord.', 'consent.needSante': 'Pour noter votre santé, il faut votre accord.',

  'onboarding.lang': 'Choisissez votre langue', 'onboarding.langHint': 'Les textes sont en français pour le moment. Les audios dans votre langue arrivent.',

  'login.title': 'Connexion', 'login.phone': 'Votre numéro de téléphone', 'login.send': 'Recevoir un code', 'login.code': 'Le code reçu par SMS', 'login.enter': 'Entrer',
  'login.offline': 'Pas de réseau. Réessayez plus tard.', 'login.error': 'Une erreur est arrivée. Réessayez.',
  'login.other': 'Ce téléphone contient les données d\'une autre personne. Déconnectez d\'abord ce compte dans « Mon profil ».',

  'profile.lang': 'Langue', 'profile.village': 'Village', 'profile.crop': 'Culture', 'profile.role': 'Je suis', 'profile.worker': 'Travailleur', 'profile.producer': 'Producteur',
  'profile.villageLater': 'Connectez-vous pour choisir votre village.', 'profile.consents': 'Mes accords', 'profile.logout': 'Se déconnecter', 'profile.delete': 'Supprimer mon compte',
  'profile.logoutConfirm': 'Tout sera effacé de ce téléphone.', 'profile.logoutPending': '{n} saisies ne sont pas encore envoyées. Elles seront perdues.',
  'profile.deleteConfirm': 'Votre compte et toutes vos données seront supprimés pour toujours.', 'profile.deleteFailed': 'La suppression demande du réseau. Réessayez plus tard.',

  'group.me': 'Moi', 'group.hint': 'Choisissez la personne pour qui vous notez.', 'group.add': 'Ajouter une personne', 'group.name': 'Prénom ou surnom',
  'group.read': 'Lisez chaque texte à la personne. C\'est elle qui répond.', 'group.stop': 'Sans cet accord, on ne peut pas noter ses journées.',

  'crop.rice': 'Riz', 'crop.maize': 'Maïs', 'crop.millet': 'Mil', 'crop.sorghum': 'Sorgho', 'crop.groundnut': 'Arachide', 'crop.cotton': 'Coton',
  'crop.cashew': 'Anacarde', 'crop.banana': 'Banane', 'crop.vegetables': 'Légumes', 'crop.other': 'Autre',
} as const;

export type Key = keyof typeof fr;
