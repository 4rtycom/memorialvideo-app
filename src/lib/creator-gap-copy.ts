import type { LaunchLanguage } from '@memorialvideo/contracts';

/**
 * Screens that were English-only in every other language (Music Director, pack choice, venue handoff,
 * contribution status). Only Dutch is filled in so far; other languages still fall back to English until
 * a translator provides them.
 */
export const gapDrafts: Partial<Record<LaunchLanguage, Record<string, string>>> = {
  nl: {
    'creator.share.checklistDownload': 'Download checklist en draaiboek',
    'creator.share.checklistDownloadHint':
      'Alleen tekst: tips voor de zaal en de volgorde van de dienst. Beschikbaar voordat het volledige pakket is ontgrendeld.',
    'creator.share.renderStale':
      'De film is aangepast. Deze download is een eerdere versie. Maak eerst een nieuwe definitieve film.',
    'creator.share.venueHandoff': 'Overdracht aan de zaal',
    'creator.share.handoffPack': 'Download het ceremoniepakket naar de computer in de zaal',
    'creator.share.handoffCue': 'Print het draaiboek of bewaar het',
    'creator.share.handoffPlayer':
      'Open ceremony-player.html (of de ceremoniespeler in de app) voor het pauzeren bij een toespraak',
    'creator.share.handoffRehearse': 'Oefen pauzeren en hervatten vóór de dienst',
    'creator.share.handoffShareSecondary': 'Een privélink voor de familie is optioneel en bijzaak',
    'creator.share.optionalLabel': 'OPTIONEEL',
    'creator.collection.lock': 'Bijdragen afsluiten',
    'creator.collection.open': 'Bijdragen heropenen',
    'creator.collection.statusOpen': 'Verzameling open: uitgenodigde gasten kunnen herinneringen toevoegen.',
    'creator.collection.statusLocked':
      'Verzameling gesloten: uploads van gasten staan op pauze tot je weer opent.',
    'creator.collection.statusNotStarted': 'Nog niet gestart: maak een uitnodiging om de verzameling te openen.',
    'creator.collection.error': 'De verzameling bijwerken is niet gelukt.',
    'creator.pack.buyStripe': 'Kopen',
    'creator.pack.retry': 'Probeer opnieuw',
    'creator.pack.checkoutFailed': 'De betaling kon niet starten. Probeer het opnieuw.',
    'creator.pack.chooseTitle': 'Je herdenkingsfilm',
    'creator.pack.filmLength': 'Lengte van de afgewerkte film',
    'creator.pack.projectedLength': 'Verwachte lengte van de film',
    'creator.pack.projectedFromFilm': 'Gebaseerd op je huidige filmindeling.',
    'creator.pack.projectedFromSongs':
      'Gebaseerd op je {count} lievelingsliedjes die helemaal worden afgespeeld. We korten nooit een dierbaar lied in om in een korter pakket te passen.',
    'creator.pack.projectedEstimateNote':
      'Liedlengtes zijn geschat op ongeveer 3½ minuut per lied.',
    'creator.pack.noSilentShorten':
      'Liedjes worden bij het afrekenen nooit stilletjes ingekort.',
    'creator.pack.tooShortForFilm': 'Te kort voor deze film',
    'creator.pack.allowance': 'Inbegrepen',
    'creator.pack.upToMinutes': 'Tot {minutes} minuten',
    'creator.pack.upgradeOver10':
      'Je film duurt langer dan 10 minuten, daarom hebben we je naar het volgende pakket gezet (Life Story).',
    'creator.pack.upgradeOver20':
      'Je film duurt langer dan de 30 minuten die bij de prijs horen. Maak hem eerst korter, bijvoorbeeld door een paar herinneringen weg te laten. Daarna kun je hem kopen.',
    'creator.pack.upgradeSongsOver10':
      'Je liedjes duren samen langer dan 30 minuten. Laat een lied weg of kies kortere liedjes. Daarna kun je de film kopen.',
    'creator.pack.upgradeSongsOver20':
      'Je lievelingsliedjes duren samen langer dan 30 minuten. Laat een lied weg of kies kortere liedjes. Daarna kun je de film kopen.',
    'creator.music.projectedLength': 'Verwachte lengte van de film met deze liedjes: {clock}',
    'creator.music.projectedUpgrade':
      'Dit is langer dan de {minutes} minuten die bij de prijs horen. Laat een lied weg of kies kortere liedjes voordat je de film koopt.',
    'creator.music.projectedOk': 'Dit past binnen de 30 minuten die bij de prijs horen.',
    'creator.music.applyMix': 'Voeg muziek toe aan je film',
    'creator.music.applyHint':
      'Bewaar je liedjes en voeg daarna de beschikbare muziek toe aan de film wanneer je er klaar voor bent.',
    'creator.music.directorTitle': 'Muziekregie',
    'creator.music.directorIntro':
      'Vul de liedjes voor de dienst in: binnenkomst, lied 1 tot en met 4 en afscheid. Typ de titel en artiest, of plak een link van Spotify, Apple Music of YouTube, zodat de uitvaartonderneming weet wat er gespeeld wordt. Laat een moment leeg als je het niet nodig hebt.',
    'creator.music.directorLoading': 'Muziekregie laden…',
    'creator.music.directorLoadFailed': 'Muziekregie kon niet worden geladen.',
    'creator.music.directorSaveFailed': 'Je muziekkeuzes konden niet worden bewaard.',
    'creator.music.directorSaved': 'Muziekkeuzes bewaard.',
    'creator.music.directorApplied': 'Muziek is aan je film toegevoegd.',
    'creator.music.safe': 'Je werk is nog veilig.',
    'creator.music.retry': 'Probeer opnieuw',
    'creator.music.saveOpening': 'Openingswoorden bewaren',
    'creator.music.songTitle': 'Titel van het lied',
    'creator.music.songArtist': 'Artiest',
    'creator.music.songLink': 'Link (optionele verwijzing)',
    'creator.music.songLinkHint':
      'We bewaren de link als notitie voor de zaal. We downloaden nooit automatisch streaming-audio.',
    'creator.music.markVenue': 'De zaal speelt dit af',
    'creator.music.clearSlot': 'Wissen',
    'creator.music.search': 'Zoek op titel of artiest',
    'creator.music.searchPlaceholder': 'bijv. Still Water, warm…',
    'creator.music.selected': 'Gekozen',
    'creator.music.useSong': 'Kiezen',
    'creator.music.noSearchHits': 'Geen liedjes gevonden. Zoek anders of plak hierboven een link.',
    'creator.music.pausesTitle': 'Pauzes voor toespraken',
    'creator.music.pausesIntro':
      'Voeg een wachtmoment toe voor een toespraak. Tijdens de dienst hervat de bediener wanneer het kan.',
    'creator.music.source.empty': 'Nog niet ingevuld',
    'creator.music.source.song_identified': 'Ingevuld voor de uitvaartonderneming',
    'creator.music.source.audio_available': 'Voorbeeld beschikbaar',
    'creator.music.source.venue_playback': 'De uitvaartonderneming speelt dit af',
    'creator.music.source.embedded_audio_licensed': 'Met licentie in de film',
    'creator.music.slot.opening': 'Binnenkomst',
    'creator.music.slot.memories': 'Lied 1',
    'creator.music.slot.song2': 'Lied 2',
    'creator.music.slot.song3': 'Lied 3',
    'creator.music.slot.song4': 'Lied 4',
    'creator.music.slot.farewell': 'Afscheid',
    'creator.music.addPauseAfter': 'Pauze na {slot}',
    'creator.music.noPauses': 'Nog geen pauzes voor toespraken.',
    'creator.music.pauseAfter': 'Na {slot}',
    'creator.music.pauseBefore': 'Vóór het eerste lied',
    'creator.music.removePause': 'Verwijderen',
    'creator.music.pauseDefaultLabel': 'Toespraak',
    'creator.music.pauseDefaultNote': 'Blijf op een stilstaand beeld tot de bediener hervat',
    'creator.music.working': 'Bezig…',
    'creator.music.saveChoices': 'Liedkeuzes bewaren',
    'creator.music.addToFilm': 'Voeg muziek toe aan je film',
    'creator.music.filmHasMusic': 'Muziek in je film · {count} fragment(en)',
    'creator.music.applyHintFamily':
      'Voeg de beschikbare muziek aan de film toe wanneer je er klaar voor bent. Links naar liedjes blijven verwijzingen voor de zaal.',
    'creator.music.needFilm': 'Maak eerst je eerste film voordat je er muziek aan toevoegt.',
    'creator.music.needFilmHint':
      'Je kunt nu al liedjes kiezen. Voeg ze toe aan de film zodra de eerste film is ingedeeld.',
    'creator.music.sourceTruth':
      'De status laat zien of een lied is genoteerd, door de zaal wordt afgespeeld of klaar is om te beluisteren. We doen nooit alsof streaminglinks in de film zitten.',
    'creator.music.previewUnavailable': 'Voorbeeld is nu niet beschikbaar.',
    'creator.share.statusActive': 'Actief',
    'creator.share.statusRevoked': 'Ingetrokken',
    'creator.share.statusExpired': 'Verlopen',
  },
};
