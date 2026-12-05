/** Drafts for names of people and family members / activity (de, fr, es, pt, it, pl). Needs native review. */
export const peopleLocales = {
  de: {
    title: 'Personen in dieser Erinnerung',
    body: 'Fügen Sie die Namen der Personen auf den Fotos hinzu. Nichts wird automatisch erkannt: Nur Namen, die Sie selbst hinzufügen, werden gespeichert.',
    loading: 'Wird geladen…', loadFailed: 'Die Namen konnten nicht geladen werden.', safe: 'Ihre Arbeit an der Erinnerung ist sicher.', retry: 'Erneut versuchen',
    on: 'Namen sind für diese Erinnerung eingeschaltet.', off: 'Namen sind ausgeschaltet. Schalten Sie sie ein, um Namen hinzuzufügen.',
    allow: 'Namen einschalten', stop: 'Namen ausschalten', allowed: 'Namen eingeschaltet.', stopped: 'Namen ausgeschaltet.',
    needConsent: 'Schalten Sie zuerst die Namen ein.', saveFailed: 'Speichern fehlgeschlagen. Bitte versuchen Sie es erneut.',
    labels: 'Namen', placeholder: 'z. B. Tante Maria', name: 'Name', add: 'Name hinzufügen', saved: 'Name gespeichert.', none: 'Noch keine Namen.',
  },
  fr: {
    title: 'Les personnes de cet hommage',
    body: 'Ajoutez le nom des personnes qui figurent sur les photos. Rien n’est reconnu automatiquement : seuls les noms que vous ajoutez sont conservés.',
    loading: 'Chargement…', loadFailed: 'Les noms n’ont pas pu être chargés.', safe: 'Votre travail sur l’hommage est en sécurité.', retry: 'Réessayer',
    on: 'Les noms sont activés pour cet hommage.', off: 'Les noms sont désactivés. Activez-les pour ajouter des noms.',
    allow: 'Activer les noms', stop: 'Désactiver les noms', allowed: 'Noms activés.', stopped: 'Noms désactivés.',
    needConsent: 'Activez d’abord les noms.', saveFailed: 'L’enregistrement a échoué. Veuillez réessayer.',
    labels: 'Noms', placeholder: 'ex. tante Maria', name: 'Nom', add: 'Ajouter un nom', saved: 'Nom enregistré.', none: 'Pas encore de noms.',
  },
  es: {
    title: 'Las personas de este homenaje',
    body: 'Añada los nombres de las personas que aparecen en las fotos. Nada se reconoce automáticamente: solo se guardan los nombres que usted añade.',
    loading: 'Cargando…', loadFailed: 'No se pudieron cargar los nombres.', safe: 'Su trabajo en el homenaje está a salvo.', retry: 'Reintentar',
    on: 'Los nombres están activados en este homenaje.', off: 'Los nombres están desactivados. Actívelos para añadir nombres.',
    allow: 'Activar los nombres', stop: 'Desactivar los nombres', allowed: 'Nombres activados.', stopped: 'Nombres desactivados.',
    needConsent: 'Active primero los nombres.', saveFailed: 'No se pudo guardar. Inténtelo de nuevo.',
    labels: 'Nombres', placeholder: 'p. ej. tía María', name: 'Nombre', add: 'Añadir nombre', saved: 'Nombre guardado.', none: 'Aún no hay nombres.',
  },
  pt: {
    title: 'As pessoas desta homenagem',
    body: 'Adicione os nomes das pessoas que aparecem nas fotografias. Nada é reconhecido automaticamente: só são guardados os nomes que adicionar.',
    loading: 'A carregar…', loadFailed: 'Não foi possível carregar os nomes.', safe: 'O seu trabalho na homenagem está seguro.', retry: 'Tentar novamente',
    on: 'Os nomes estão ativados nesta homenagem.', off: 'Os nomes estão desativados. Ative-os para adicionar nomes.',
    allow: 'Ativar os nomes', stop: 'Desativar os nomes', allowed: 'Nomes ativados.', stopped: 'Nomes desativados.',
    needConsent: 'Ative primeiro os nomes.', saveFailed: 'Não foi possível guardar. Tente novamente.',
    labels: 'Nomes', placeholder: 'p. ex. tia Maria', name: 'Nome', add: 'Adicionar nome', saved: 'Nome guardado.', none: 'Ainda não há nomes.',
  },
  it: {
    title: 'Le persone di questo ricordo',
    body: 'Aggiungi i nomi delle persone che compaiono nelle foto. Nulla viene riconosciuto in automatico: si salvano solo i nomi che aggiungi tu.',
    loading: 'Caricamento…', loadFailed: 'Impossibile caricare i nomi.', safe: 'Il tuo lavoro sul ricordo è al sicuro.', retry: 'Riprova',
    on: 'I nomi sono attivi per questo ricordo.', off: 'I nomi sono disattivati. Attivali per aggiungere nomi.',
    allow: 'Attiva i nomi', stop: 'Disattiva i nomi', allowed: 'Nomi attivati.', stopped: 'Nomi disattivati.',
    needConsent: 'Attiva prima i nomi.', saveFailed: 'Salvataggio non riuscito. Riprova.',
    labels: 'Nomi', placeholder: 'es. zia Maria', name: 'Nome', add: 'Aggiungi nome', saved: 'Nome salvato.', none: 'Ancora nessun nome.',
  },
  pl: {
    title: 'Osoby w tym wspomnieniu',
    body: 'Dodaj imiona osób widocznych na zdjęciach. Nic nie jest rozpoznawane automatycznie: zapisujemy tylko imiona dodane przez ciebie.',
    loading: 'Wczytywanie…', loadFailed: 'Nie udało się wczytać imion.', safe: 'Twoja praca nad wspomnieniem jest bezpieczna.', retry: 'Spróbuj ponownie',
    on: 'Imiona są włączone w tym wspomnieniu.', off: 'Imiona są wyłączone. Włącz je, aby dodać imiona.',
    allow: 'Włącz imiona', stop: 'Wyłącz imiona', allowed: 'Imiona włączone.', stopped: 'Imiona wyłączone.',
    needConsent: 'Najpierw włącz imiona.', saveFailed: 'Nie udało się zapisać. Spróbuj ponownie.',
    labels: 'Imiona', placeholder: 'np. ciocia Maria', name: 'Imię', add: 'Dodaj imię', saved: 'Imię zapisane.', none: 'Nie ma jeszcze imion.',
  },
};

const EVENTS = ['tribute_created', 'memory_added', 'invite_created', 'invite_revoked', 'timeline_edited', 'render_enqueued', 'render_failed', 'render_ready', 'share_created', 'member_added', 'checklist_updated', 'pack_fulfilled', 'placement_proposed', 'placement_confirmed', 'collaboration_decision'] as const;
const zip = (values: readonly string[]) => Object.fromEntries(EVENTS.map((key, i) => [key, values[i]!])) as Record<string, string>;

export const membersLocales = {
  de: {
    title: 'Familienmitglieder', body: 'Führen Sie eine Liste, wer mithilft. Damit jemand Fotos hinzufügen kann, senden Sie einen Einladungslink über „Familie einladen“.',
    placeholder: 'Name', add: 'Hinzufügen', revoke: 'Entfernen', revokeError: 'Diese Person konnte nicht entfernt werden.', addError: 'Diese Person konnte nicht hinzugefügt werden.',
    activity: 'Aktivität', activityBody: 'Was in dieser Erinnerung passiert ist. Dateinamen und Nachrichten werden hier nicht gezeigt.', none: 'Noch keine Aktivität.',
    roles: { owner: 'Inhaber', editor: 'Darf bearbeiten', viewer: 'Darf ansehen' }, revoked: 'entfernt',
    events: zip(['Erinnerung erstellt', 'Erinnerungsstück hinzugefügt', 'Einladung erstellt', 'Einladung zurückgezogen', 'Film bearbeitet', 'Film wird erstellt', 'Film konnte nicht fertiggestellt werden', 'Film fertig', 'Privater Link erstellt', 'Familienmitglied hinzugefügt', 'Checkliste für die Feier aktualisiert', 'Erinnerungspaket freigeschaltet', 'Platz für einen Beitrag vorgeschlagen', 'Platz bestätigt oder rückgängig gemacht', 'Entscheidung der Familie festgehalten']),
  },
  fr: {
    title: 'Membres de la famille', body: 'Gardez une liste des personnes qui aident. Pour qu’une personne ajoute des photos, envoyez-lui un lien d’invitation depuis « Inviter la famille ».',
    placeholder: 'Nom', add: 'Ajouter', revoke: 'Retirer', revokeError: 'Cette personne n’a pas pu être retirée.', addError: 'Cette personne n’a pas pu être ajoutée.',
    activity: 'Activité', activityBody: 'Ce qui s’est passé dans cet hommage. Les noms de fichiers et les messages n’apparaissent pas ici.', none: 'Pas encore d’activité.',
    roles: { owner: 'Propriétaire', editor: 'Peut modifier', viewer: 'Peut regarder' }, revoked: 'retiré',
    events: zip(['Hommage créé', 'Souvenir ajouté', 'Invitation créée', 'Invitation retirée', 'Film modifié', 'Film en cours de création', 'Le film n’a pas pu être terminé', 'Film prêt', 'Lien privé créé', 'Membre de la famille ajouté', 'Liste de la cérémonie mise à jour', 'Pack hommage débloqué', 'Place proposée pour une contribution', 'Place confirmée ou annulée', 'Décision de la famille enregistrée']),
  },
  es: {
    title: 'Familiares', body: 'Lleve una lista de quién ayuda. Para que alguien añada fotos, envíele un enlace de invitación desde «Invitar a la familia».',
    placeholder: 'Nombre', add: 'Añadir', revoke: 'Quitar', revokeError: 'No se pudo quitar a esa persona.', addError: 'No se pudo añadir a esa persona.',
    activity: 'Actividad', activityBody: 'Lo que ha pasado en este homenaje. Aquí no se muestran nombres de archivos ni mensajes.', none: 'Aún no hay actividad.',
    roles: { owner: 'Propietario', editor: 'Puede editar', viewer: 'Puede ver' }, revoked: 'quitado',
    events: zip(['Homenaje creado', 'Recuerdo añadido', 'Invitación creada', 'Invitación retirada', 'Película editada', 'Película en preparación', 'No se pudo terminar la película', 'Película lista', 'Enlace privado creado', 'Familiar añadido', 'Lista de la ceremonia actualizada', 'Paquete de homenaje desbloqueado', 'Lugar propuesto para una aportación', 'Lugar confirmado o deshecho', 'Decisión de la familia registrada']),
  },
  pt: {
    title: 'Familiares', body: 'Mantenha uma lista de quem está a ajudar. Para alguém adicionar fotografias, envie-lhe uma ligação de convite em «Convidar a família».',
    placeholder: 'Nome', add: 'Adicionar', revoke: 'Retirar', revokeError: 'Não foi possível retirar essa pessoa.', addError: 'Não foi possível adicionar essa pessoa.',
    activity: 'Atividade', activityBody: 'O que aconteceu nesta homenagem. Os nomes de ficheiros e as mensagens não aparecem aqui.', none: 'Ainda não há atividade.',
    roles: { owner: 'Proprietário', editor: 'Pode editar', viewer: 'Pode ver' }, revoked: 'retirado',
    events: zip(['Homenagem criada', 'Recordação adicionada', 'Convite criado', 'Convite retirado', 'Filme editado', 'Filme em preparação', 'Não foi possível terminar o filme', 'Filme pronto', 'Ligação privada criada', 'Familiar adicionado', 'Lista da cerimónia atualizada', 'Pacote de homenagem desbloqueado', 'Lugar proposto para uma contribuição', 'Lugar confirmado ou anulado', 'Decisão da família registada']),
  },
  it: {
    title: 'Familiari', body: 'Tieni un elenco di chi sta aiutando. Per far aggiungere foto a qualcuno, mandagli un link d’invito da «Invita la famiglia».',
    placeholder: 'Nome', add: 'Aggiungi', revoke: 'Togli', revokeError: 'Impossibile togliere questa persona.', addError: 'Impossibile aggiungere questa persona.',
    activity: 'Attività', activityBody: 'Cosa è successo in questo ricordo. Nomi dei file e messaggi non compaiono qui.', none: 'Ancora nessuna attività.',
    roles: { owner: 'Titolare', editor: 'Può modificare', viewer: 'Può guardare' }, revoked: 'tolto',
    events: zip(['Ricordo creato', 'Momento aggiunto', 'Invito creato', 'Invito ritirato', 'Film modificato', 'Film in preparazione', 'Impossibile completare il film', 'Film pronto', 'Link privato creato', 'Familiare aggiunto', 'Lista della cerimonia aggiornata', 'Pacchetto ricordo sbloccato', 'Posto proposto per un contributo', 'Posto confermato o annullato', 'Decisione della famiglia registrata']),
  },
  pl: {
    title: 'Członkowie rodziny', body: 'Prowadź listę osób, które pomagają. Aby ktoś mógł dodać zdjęcia, wyślij mu link z zaproszeniem w „Zaproś rodzinę”.',
    placeholder: 'Imię', add: 'Dodaj', revoke: 'Usuń', revokeError: 'Nie udało się usunąć tej osoby.', addError: 'Nie udało się dodać tej osoby.',
    activity: 'Aktywność', activityBody: 'Co działo się w tym wspomnieniu. Nazwy plików i wiadomości nie są tu pokazywane.', none: 'Nie ma jeszcze aktywności.',
    roles: { owner: 'Właściciel', editor: 'Może edytować', viewer: 'Może oglądać' }, revoked: 'usunięto',
    events: zip(['Utworzono wspomnienie', 'Dodano pamiątkę', 'Utworzono zaproszenie', 'Wycofano zaproszenie', 'Edytowano film', 'Film w przygotowaniu', 'Nie udało się dokończyć filmu', 'Film gotowy', 'Utworzono prywatny link', 'Dodano członka rodziny', 'Zaktualizowano listę na uroczystość', 'Odblokowano pakiet wspomnieniowy', 'Zaproponowano miejsce dla wkładu', 'Potwierdzono lub cofnięto miejsce', 'Zapisano decyzję rodziny']),
  },
};
