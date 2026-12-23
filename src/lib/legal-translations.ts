import type { LegalPageKey, LegalSection } from '@/lib/legal-content';

/**
 * Draft translations of the legal pages (de, fr, es, pt, it, pl), sentence by sentence from
 * the English text. Like the English and Dutch text they need a lawyer's review before
 * launch in each country.
 */
type Page = { updated: string; sections: LegalSection[] };
type Pages = Record<LegalPageKey, Page>;

const UPDATED = '2026-12-05';
const page = (sections: Array<[string, string[]]>): Page => ({
  updated: UPDATED,
  sections: sections.map(([heading, paragraphs]) => ({ heading, paragraphs })),
});

const de: Pages = {
  privacy: page([
    ['Was wir speichern', [
      'Wenn Sie eine Erinnerung anlegen, speichern wir den Namen, den Sie eingeben, die Fotos, Videos und Musik, die Sie hinzufügen, die Worte, die Sie schreiben, und die daraus entstehenden Filme. Wenn Angehörige über einen Einladungslink Erinnerungen hinzufügen, speichern wir auch den Namen, den sie angeben.',
      'Wenn Sie sich anmelden, speichern wir Ihre E-Mail-Adresse, damit Sie später zu Ihren Erinnerungen zurückkehren können.',
    ]],
    ['Wer es sehen kann', [
      'Erinnerungen sind standardmäßig privat. Nur Sie und die Personen, die Sie einladen, sehen, was darin enthalten ist. Nichts wird öffentlich gezeigt, es sei denn, Sie entscheiden sich, einen Film zu teilen.',
      'Wir verkaufen Ihre Daten nicht und verwenden Ihre Fotos oder Filme nicht für Werbung.',
    ]],
    ['Wer uns beim Betrieb hilft', [
      'Wir nutzen Anbieter für Hosting und Speicherung, um Ihre Dateien aufzubewahren, und einen Zahlungsanbieter (Stripe), wenn Sie das Erinnerungspaket kaufen. Zahlungsdaten gehen an den Zahlungsanbieter; Ihre Kartennummer sehen wir nie.',
    ]],
    ['Ihre Daten löschen', [
      'Sie können eine Erinnerung jederzeit über die Kontoseite löschen. Dabei verschwindet die Erinnerung zusammen mit ihren Fotos, Videos, hochgeladener Musik und Filmen. Das lässt sich nicht rückgängig machen.',
    ]],
    ['Ihre Rechte', [
      'Sie können verlangen, die personenbezogenen Daten, die wir über Sie haben, einzusehen, zu berichtigen, zu exportieren oder zu löschen, und Sie können der Art ihrer Verwendung widersprechen. Wenn Sie in der Europäischen Union leben, können Sie sich außerdem bei Ihrer nationalen Datenschutzbehörde beschweren.',
    ]],
  ]),
  terms: page([
    ['Was dieser Dienst ist', [
      'MemorialVideo hilft Ihnen, Fotos, Videos und Musik zu einem Film zusammenzuführen, um an einen Menschen zu erinnern. Sie bestimmen, was Sie hinzufügen und mit wem Sie es teilen.',
    ]],
    ['Was Sie hinzufügen', [
      'Sie bestätigen, dass Sie die Fotos, Videos und Musik, die Sie hochladen, verwenden dürfen oder dass Sie die Erlaubnis der Rechteinhaber haben. Die Inhalte bleiben Ihre; wir verwenden sie nur, um den Dienst für Sie zu betreiben.',
      'Laden Sie bitte nichts Rechtswidriges hoch und nichts, was anderen schadet.',
    ]],
    ['Musik', [
      'Manche Musik darf nicht in einem Film verwendet werden, den Sie teilen oder öffentlich abspielen. Die App zeigt Ihnen, wenn ein Titel eine Erlaubnis braucht. Sie sind dafür verantwortlich, nur Musik zu verwenden, die Sie verwenden dürfen.',
    ]],
    ['Erinnerungspaket und Zahlungen', [
      'Das Erinnerungspaket ist ein einmaliger Kauf, der die beim Kauf genannten Funktionen freischaltet. Zahlungen wickelt unser Zahlungsanbieter ab. Wenn bei einer Zahlung oder einem Film etwas schiefgeht, melden Sie sich bei uns; wir helfen Ihnen gern.',
    ]],
    ['Änderungen und Haftung', [
      'Wir können den Dienst verbessern oder ändern. Wir gehen sorgfältig mit Ihren Dateien um, bewahren Sie aber selbst eine Kopie von Filmen auf, die Sie nicht verlieren möchten. Soweit gesetzlich zulässig, haften wir nicht für mittelbare Schäden.',
    ]],
  ]),
  cookies: page([
    ['Nur die Cookies, die der Dienst braucht', [
      'MemorialVideo verwendet wenige Cookies, die für den Betrieb unbedingt nötig sind. Wir verwenden keine Werbe- oder Tracking-Cookies; deshalb gibt es keinen Cookie-Hinweis zum Bestätigen.',
    ]],
    ['Die Cookies, die wir setzen', [
      'Sprachwahl: merkt sich die gewählte Sprache.',
      'Aktive Erinnerung: merkt sich, welche Erinnerung Sie geöffnet haben.',
      'Kontositzung: hält Sie nach der Anmeldung angemeldet.',
      'Gastsitzung: erlaubt Angehörigen, die einen Einladungslink geöffnet haben, ohne Konto Erinnerungen hinzuzufügen.',
    ]],
  ]),
};

const fr: Pages = {
  privacy: page([
    ['Ce que nous conservons', [
      'Lorsque vous créez un hommage, nous conservons le nom que vous saisissez, les photos, vidéos et musiques que vous ajoutez, les mots que vous écrivez et les films réalisés à partir de ceux-ci. Si des proches ajoutent des souvenirs via un lien d’invitation, nous conservons aussi le nom qu’ils indiquent.',
      'Si vous vous connectez, nous conservons votre adresse e-mail afin que vous puissiez revenir à vos hommages.',
    ]],
    ['Qui peut le voir', [
      'Les hommages sont privés par défaut. Seuls vous et les personnes que vous invitez pouvez voir leur contenu. Rien n’est rendu public, sauf si vous choisissez de partager un film.',
      'Nous ne vendons pas vos données et n’utilisons pas vos photos ou vos films à des fins publicitaires.',
    ]],
    ['Qui nous aide à faire fonctionner le service', [
      'Nous faisons appel à des prestataires d’hébergement et de stockage pour conserver vos fichiers, et à un prestataire de paiement (Stripe) lorsque vous achetez le pack hommage. Les données de paiement sont transmises au prestataire de paiement ; nous ne voyons jamais votre numéro de carte.',
    ]],
    ['Supprimer vos données', [
      'Vous pouvez supprimer un hommage à tout moment depuis la page du compte. La suppression efface l’hommage avec ses photos, vidéos, musiques téléversées et films, et elle est irréversible.',
    ]],
    ['Vos droits', [
      'Vous pouvez demander à consulter, corriger, exporter ou effacer les données personnelles que nous détenons à votre sujet, et vous pouvez vous opposer à la manière dont nous les utilisons. Si vous résidez dans l’Union européenne, vous pouvez aussi adresser une réclamation à votre autorité nationale de protection des données.',
    ]],
  ]),
  terms: page([
    ['Ce qu’est ce service', [
      'MemorialVideo vous aide à réunir photos, vidéos et musiques dans un film pour rendre hommage à une personne. Vous décidez de ce que vous ajoutez et avec qui vous le partagez.',
    ]],
    ['Ce que vous ajoutez', [
      'Vous confirmez avoir le droit d’utiliser les photos, vidéos et musiques que vous téléversez, ou disposer de l’autorisation des titulaires de ces droits. Vous restez propriétaire de vos contenus ; nous ne les utilisons que pour faire fonctionner le service pour vous.',
      'Merci de ne rien téléverser d’illicite ni de nuisible à autrui.',
    ]],
    ['Musique', [
      'Certaines musiques ne peuvent pas figurer dans un film que vous partagez ou diffusez en public. L’application vous indique quand un morceau nécessite une autorisation. Il vous appartient d’utiliser uniquement de la musique que vous êtes autorisé à utiliser.',
    ]],
    ['Pack hommage et paiements', [
      'Le pack hommage est un achat unique qui débloque les fonctionnalités indiquées lors de l’achat. Les paiements sont traités par notre prestataire de paiement. En cas de problème avec un paiement ou un film, contactez-nous : nous vous aiderons.',
    ]],
    ['Modifications et responsabilité', [
      'Nous pouvons améliorer ou modifier le service. Nous prenons soin de vos fichiers, mais conservez votre propre copie des films irremplaçables. Dans les limites permises par la loi, nous ne sommes pas responsables des dommages indirects.',
    ]],
  ]),
  cookies: page([
    ['Uniquement les cookies nécessaires au service', [
      'MemorialVideo utilise un petit nombre de cookies strictement nécessaires à son fonctionnement. Nous n’utilisons pas de cookies publicitaires ni de suivi ; il n’y a donc pas de bandeau de cookies à accepter.',
    ]],
    ['Les cookies que nous déposons', [
      'Choix de la langue : mémorise la langue choisie.',
      'Hommage actif : mémorise l’hommage que vous avez ouvert.',
      'Session de compte : vous garde connecté après la connexion.',
      'Session invité : permet à un proche ayant ouvert un lien d’invitation d’ajouter des souvenirs sans compte.',
    ]],
  ]),
};

const es: Pages = {
  privacy: page([
    ['Qué guardamos', [
      'Cuando crea un homenaje, guardamos el nombre que escribe, las fotos, vídeos y música que añade, las palabras que redacta y las películas que se hacen con ellos. Si sus familiares añaden recuerdos mediante un enlace de invitación, también guardamos el nombre que indican.',
      'Si inicia sesión, guardamos su correo electrónico para que pueda volver a sus homenajes.',
    ]],
    ['Quién puede verlo', [
      'Los homenajes son privados por defecto. Solo usted y las personas a las que invite pueden ver su contenido. Nada se muestra públicamente, salvo que usted decida compartir una película.',
      'No vendemos sus datos ni usamos sus fotos o películas con fines publicitarios.',
    ]],
    ['Quién nos ayuda a prestar el servicio', [
      'Usamos proveedores de alojamiento y almacenamiento para guardar sus archivos, y un proveedor de pagos (Stripe) cuando compra el paquete de homenaje. Los datos de pago van al proveedor de pagos; nunca vemos su número de tarjeta.',
    ]],
    ['Eliminar sus datos', [
      'Puede eliminar un homenaje en cualquier momento desde la página de su cuenta. Al eliminarlo se borra junto con sus fotos, vídeos, música subida y películas, y no se puede deshacer.',
    ]],
    ['Sus derechos', [
      'Puede solicitar ver, corregir, exportar o borrar los datos personales que tenemos sobre usted, y puede oponerse a cómo los usamos. Si reside en la Unión Europea, también puede presentar una reclamación ante su autoridad nacional de protección de datos.',
    ]],
  ]),
  terms: page([
    ['Qué es este servicio', [
      'MemorialVideo le ayuda a reunir fotos, vídeos y música en una película para recordar a alguien. Usted decide qué añade y con quién lo comparte.',
    ]],
    ['Lo que usted añade', [
      'Usted confirma que tiene derecho a usar las fotos, vídeos y música que sube, o que cuenta con el permiso de quienes tienen esos derechos. El contenido sigue siendo suyo; solo lo usamos para prestarle el servicio.',
      'Por favor, no suba nada ilícito ni nada que perjudique a otras personas.',
    ]],
    ['Música', [
      'Hay música que no se puede incluir en una película que comparta o reproduzca en público. La aplicación le avisa cuando una canción necesita permiso. Usted es responsable de usar solo música que tenga permitido usar.',
    ]],
    ['Paquete de homenaje y pagos', [
      'El paquete de homenaje es una compra única que desbloquea las funciones indicadas al comprarlo. Los pagos los gestiona nuestro proveedor de pagos. Si algo sale mal con un pago o una película, póngase en contacto con nosotros y le ayudaremos.',
    ]],
    ['Cambios y responsabilidad', [
      'Podemos mejorar o cambiar el servicio. Cuidamos sus archivos, pero conserve usted una copia de las películas que no pueda reemplazar. En la medida en que la ley lo permita, no somos responsables de daños indirectos.',
    ]],
  ]),
  cookies: page([
    ['Solo las cookies que el servicio necesita', [
      'MemorialVideo usa un pequeño número de cookies estrictamente necesarias para funcionar. No usamos cookies publicitarias ni de seguimiento, por eso no hay ningún aviso de cookies que aceptar.',
    ]],
    ['Las cookies que usamos', [
      'Elección de idioma: recuerda el idioma que eligió.',
      'Homenaje activo: recuerda qué homenaje tiene abierto.',
      'Sesión de cuenta: mantiene su sesión iniciada.',
      'Sesión de invitado: permite que un familiar que abrió un enlace de invitación añada recuerdos sin cuenta.',
    ]],
  ]),
};

const pt: Pages = {
  privacy: page([
    ['O que guardamos', [
      'Quando cria uma homenagem, guardamos o nome que indica, as fotografias, vídeos e músicas que adiciona, as palavras que escreve e os filmes feitos a partir deles. Se familiares adicionarem recordações através de uma ligação de convite, guardamos também o nome que indicarem.',
      'Se iniciar sessão, guardamos o seu endereço de e-mail para poder voltar às suas homenagens.',
    ]],
    ['Quem pode ver', [
      'As homenagens são privadas por predefinição. Só o próprio e as pessoas que convidar podem ver o que contêm. Nada é mostrado publicamente, a não ser que decida partilhar um filme.',
      'Não vendemos os seus dados nem usamos as suas fotografias ou filmes para publicidade.',
    ]],
    ['Quem nos ajuda a prestar o serviço', [
      'Usamos fornecedores de alojamento e armazenamento para guardar os seus ficheiros, e um fornecedor de pagamentos (Stripe) quando compra o pacote de homenagem. Os dados de pagamento vão para o fornecedor de pagamentos; nunca vemos o número do seu cartão.',
    ]],
    ['Apagar os seus dados', [
      'Pode apagar uma homenagem a qualquer momento na página da conta. Ao apagar, a homenagem desaparece com as suas fotografias, vídeos, músicas carregadas e filmes, e não é possível anular.',
    ]],
    ['Os seus direitos', [
      'Pode pedir para consultar, corrigir, exportar ou apagar os dados pessoais que temos sobre si, e pode opor-se à forma como os usamos. Se residir na União Europeia, pode também apresentar uma reclamação à sua autoridade nacional de proteção de dados.',
    ]],
  ]),
  terms: page([
    ['O que é este serviço', [
      'O MemorialVideo ajuda-o a juntar fotografias, vídeos e música num filme para recordar alguém. É o próprio que decide o que adiciona e com quem partilha.',
    ]],
    ['O que adiciona', [
      'Confirma que tem o direito de usar as fotografias, vídeos e músicas que carrega, ou que tem autorização de quem detém esses direitos. O conteúdo continua a ser seu; só o usamos para lhe prestar o serviço.',
      'Não carregue nada ilícito nem nada que prejudique outras pessoas.',
    ]],
    ['Música', [
      'Há músicas que não podem ser incluídas num filme que partilhe ou reproduza em público. A aplicação indica quando uma música precisa de autorização. É responsável por usar apenas música que tenha autorização para usar.',
    ]],
    ['Pacote de homenagem e pagamentos', [
      'O pacote de homenagem é uma compra única que desbloqueia as funcionalidades indicadas na compra. Os pagamentos são tratados pelo nosso fornecedor de pagamentos. Se algo correr mal com um pagamento ou um filme, contacte-nos e ajudamos.',
    ]],
    ['Alterações e responsabilidade', [
      'Podemos melhorar ou alterar o serviço. Cuidamos dos seus ficheiros, mas guarde uma cópia dos filmes que não possa substituir. Na medida em que a lei o permita, não somos responsáveis por danos indiretos.',
    ]],
  ]),
  cookies: page([
    ['Só os cookies de que o serviço precisa', [
      'O MemorialVideo usa um pequeno número de cookies estritamente necessários para funcionar. Não usamos cookies de publicidade nem de rastreio; por isso, não há aviso de cookies para aceitar.',
    ]],
    ['Os cookies que usamos', [
      'Escolha de idioma: lembra o idioma que escolheu.',
      'Homenagem ativa: lembra qual a homenagem que tem aberta.',
      'Sessão de conta: mantém a sessão iniciada.',
      'Sessão de convidado: permite que um familiar que abriu uma ligação de convite adicione recordações sem conta.',
    ]],
  ]),
};

const it: Pages = {
  privacy: page([
    ['Cosa conserviamo', [
      'Quando crei un ricordo, conserviamo il nome che inserisci, le foto, i video e la musica che aggiungi, le parole che scrivi e i film realizzati con questi contenuti. Se i familiari aggiungono ricordi tramite un link d’invito, conserviamo anche il nome che indicano.',
      'Se accedi, conserviamo il tuo indirizzo e-mail così puoi tornare ai tuoi ricordi.',
    ]],
    ['Chi può vederlo', [
      'I ricordi sono privati per impostazione predefinita. Solo tu e le persone che inviti potete vederne il contenuto. Nulla viene mostrato pubblicamente, a meno che tu non scelga di condividere un film.',
      'Non vendiamo i tuoi dati e non usiamo le tue foto o i tuoi film per la pubblicità.',
    ]],
    ['Chi ci aiuta a gestire il servizio', [
      'Usiamo fornitori di hosting e archiviazione per conservare i tuoi file, e un fornitore di pagamenti (Stripe) quando acquisti il pacchetto ricordo. I dati di pagamento vanno al fornitore di pagamenti; non vediamo mai il numero della tua carta.',
    ]],
    ['Eliminare i tuoi dati', [
      'Puoi eliminare un ricordo in qualsiasi momento dalla pagina dell’account. L’eliminazione rimuove il ricordo insieme a foto, video, musica caricata e film, e non può essere annullata.',
    ]],
    ['I tuoi diritti', [
      'Puoi chiedere di vedere, correggere, esportare o cancellare i dati personali che abbiamo su di te, e puoi opporti al modo in cui li usiamo. Se vivi nell’Unione europea, puoi anche presentare un reclamo all’autorità nazionale per la protezione dei dati.',
    ]],
  ]),
  terms: page([
    ['Cos’è questo servizio', [
      'MemorialVideo ti aiuta a riunire foto, video e musica in un film per ricordare una persona. Sei tu a decidere cosa aggiungere e con chi condividerlo.',
    ]],
    ['Cosa aggiungi', [
      'Confermi di avere il diritto di usare le foto, i video e la musica che carichi, oppure di avere il permesso di chi detiene quei diritti. I contenuti restano tuoi; li usiamo solo per far funzionare il servizio per te.',
      'Non caricare nulla di illecito o che possa danneggiare altre persone.',
    ]],
    ['Musica', [
      'Alcuni brani non possono essere inclusi in un film che condividi o riproduci in pubblico. L’app ti avvisa quando un brano richiede un permesso. Sei responsabile di usare solo musica che hai il diritto di usare.',
    ]],
    ['Pacchetto ricordo e pagamenti', [
      'Il pacchetto ricordo è un acquisto unico che sblocca le funzioni indicate al momento dell’acquisto. I pagamenti sono gestiti dal nostro fornitore di pagamenti. Se qualcosa va storto con un pagamento o un film, contattaci e ti aiuteremo.',
    ]],
    ['Modifiche e responsabilità', [
      'Possiamo migliorare o modificare il servizio. Abbiamo cura dei tuoi file, ma conserva una tua copia dei film che non puoi sostituire. Nei limiti consentiti dalla legge, non siamo responsabili per danni indiretti.',
    ]],
  ]),
  cookies: page([
    ['Solo i cookie di cui il servizio ha bisogno', [
      'MemorialVideo usa pochi cookie strettamente necessari al suo funzionamento. Non usiamo cookie pubblicitari o di tracciamento, quindi non c’è alcun banner dei cookie da accettare.',
    ]],
    ['I cookie che impostiamo', [
      'Scelta della lingua: ricorda la lingua che hai scelto.',
      'Ricordo attivo: ricorda quale ricordo hai aperto.',
      'Sessione dell’account: ti mantiene connesso dopo l’accesso.',
      'Sessione ospite: permette a un familiare che ha aperto un link d’invito di aggiungere ricordi senza account.',
    ]],
  ]),
};

const pl: Pages = {
  privacy: page([
    ['Co przechowujemy', [
      'Gdy tworzysz wspomnienie, przechowujemy wpisane imię i nazwisko, dodane zdjęcia, filmy i muzykę, napisane przez ciebie słowa oraz powstałe z nich filmy. Jeśli członkowie rodziny dodają wspomnienia przez link z zaproszeniem, przechowujemy też podane przez nich imię.',
      'Jeśli się zalogujesz, przechowujemy twój adres e-mail, abyś mógł wrócić do swoich wspomnień.',
    ]],
    ['Kto może to zobaczyć', [
      'Wspomnienia są domyślnie prywatne. Tylko ty i zaproszone przez ciebie osoby możecie zobaczyć ich zawartość. Nic nie jest pokazywane publicznie, chyba że zdecydujesz się udostępnić film.',
      'Nie sprzedajemy twoich danych i nie używamy twoich zdjęć ani filmów do reklamy.',
    ]],
    ['Kto pomaga nam prowadzić usługę', [
      'Korzystamy z dostawców hostingu i przechowywania danych, aby przechowywać twoje pliki, oraz z operatora płatności (Stripe), gdy kupujesz pakiet wspomnieniowy. Dane płatności trafiają do operatora płatności; nigdy nie widzimy numeru twojej karty.',
    ]],
    ['Usuwanie danych', [
      'Wspomnienie możesz w każdej chwili usunąć na stronie konta. Usunięcie kasuje wspomnienie razem ze zdjęciami, filmami, przesłaną muzyką i gotowymi filmami i nie można go cofnąć.',
    ]],
    ['Twoje prawa', [
      'Możesz poprosić o wgląd w dane osobowe, które o tobie przechowujemy, o ich poprawienie, eksport lub usunięcie, a także sprzeciwić się sposobowi, w jaki z nich korzystamy. Jeśli mieszkasz w Unii Europejskiej, możesz też złożyć skargę do krajowego organu ochrony danych.',
    ]],
  ]),
  terms: page([
    ['Czym jest ta usługa', [
      'MemorialVideo pomaga zebrać zdjęcia, filmy i muzykę w jeden film, aby upamiętnić bliską osobę. To ty decydujesz, co dodajesz i z kim to udostępniasz.',
    ]],
    ['Co dodajesz', [
      'Potwierdzasz, że masz prawo używać przesyłanych zdjęć, filmów i muzyki albo że masz zgodę osób, do których należą te prawa. Treści pozostają twoje; używamy ich tylko po to, by świadczyć ci usługę.',
      'Nie przesyłaj niczego niezgodnego z prawem ani niczego, co szkodzi innym.',
    ]],
    ['Muzyka', [
      'Niektórej muzyki nie można umieścić w filmie, który udostępniasz lub odtwarzasz publicznie. Aplikacja informuje, gdy utwór wymaga zgody. Odpowiadasz za to, by używać tylko muzyki, do której masz prawo.',
    ]],
    ['Pakiet wspomnieniowy i płatności', [
      'Pakiet wspomnieniowy to jednorazowy zakup, który odblokowuje funkcje wymienione przy zakupie. Płatności obsługuje nasz operator płatności. Jeśli coś pójdzie nie tak z płatnością lub filmem, skontaktuj się z nami, a pomożemy.',
    ]],
    ['Zmiany i odpowiedzialność', [
      'Możemy ulepszać lub zmieniać usługę. Dbamy o twoje pliki, ale zachowaj własną kopię filmów, których nie da się odtworzyć. W zakresie dozwolonym przez prawo nie odpowiadamy za szkody pośrednie.',
    ]],
  ]),
  cookies: page([
    ['Tylko pliki cookie potrzebne do działania usługi', [
      'MemorialVideo używa niewielkiej liczby plików cookie niezbędnych do działania. Nie używamy plików cookie reklamowych ani śledzących, dlatego nie ma komunikatu o plikach cookie do zaakceptowania.',
    ]],
    ['Pliki cookie, które ustawiamy', [
      'Wybór języka: zapamiętuje wybrany język.',
      'Aktywne wspomnienie: zapamiętuje, które wspomnienie masz otwarte.',
      'Sesja konta: utrzymuje zalogowanie po zalogowaniu się.',
      'Sesja gościa: pozwala członkowi rodziny, który otworzył link z zaproszeniem, dodawać wspomnienia bez konta.',
    ]],
  ]),
};

export const LEGAL_TRANSLATIONS_MORE: Record<'de' | 'fr' | 'es' | 'pt' | 'it' | 'pl', Pages> = { de, fr, es, pt, it, pl };
