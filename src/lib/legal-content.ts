import { LEGAL_TRANSLATIONS_MORE } from '@/lib/legal-translations';
/**
 * Plain-language legal pages, based on what the app actually does today (see the cookie
 * list and data list below). The draft notice is switched off at the owner's request; the
 * texts have not had a lawyer's review yet. Set LEGAL_DRAFT to true to show the notice again.
 */
export const LEGAL_DRAFT = false;

/** Optional support address: set NEXT_PUBLIC_SUPPORT_EMAIL to show a contact line and footer link. */
export function supportEmail(): string | null {
  const value = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim();
  return value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null;
}

export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalPageKey = 'privacy' | 'terms' | 'cookies';

export const LEGAL_PAGES: Record<LegalPageKey, { updated: string; sections: LegalSection[] }> = {
  privacy: {
    updated: '2026-11-19',
    sections: [
      {
        heading: 'What we keep',
        paragraphs: [
          'When you create a tribute we store the name you enter, the photos, videos and music you add, the words you write, and the films made from them. If family members add memories through an invitation link, we also keep the name they give.',
          'If you sign in, we store your email address so you can come back to your tributes.',
        ],
      },
      {
        heading: 'Who can see it',
        paragraphs: [
          'Tributes are private by default. Only you, and people you invite, can see what is in them. Nothing is shown publicly unless you choose to share a film.',
          'We do not sell your data and we do not use your photos or films to advertise.',
        ],
      },
      {
        heading: 'Who helps us run the service',
        paragraphs: [
          'We use hosting and storage providers to keep your files, and a payment provider (Stripe) when you buy a Memorial Pack. Payment details go to the payment provider; we never see your card number.',
        ],
      },
      {
        heading: 'Deleting your data',
        paragraphs: [
          'You can delete a tribute at any time from the account page. Deleting removes the tribute together with its photos, videos, music uploads and films, and it cannot be undone.',
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          'You can ask to see, correct, export or erase the personal data we hold about you, and you can object to how we use it. If you are in the European Union you can also complain to your national data protection authority.',
        ],
      },
    ],
  },
  terms: {
    updated: '2026-11-19',
    sections: [
      {
        heading: 'What this service is',
        paragraphs: [
          'MemorialVideo helps you gather photos, videos and music into a film to remember someone. You stay in control of what you add and who you share it with.',
        ],
      },
      {
        heading: 'What you add',
        paragraphs: [
          'You confirm that you have the right to use the photos, videos and music you upload, or that you have permission from the people who hold those rights. You keep ownership of your content; we only use it to run the service for you.',
          'Please do not upload anything unlawful or anything that harms others.',
        ],
      },
      {
        heading: 'Music',
        paragraphs: [
          'Some music cannot be included in a film you share or play in public. The app tells you when a track needs permission. You are responsible for using music you are allowed to use.',
        ],
      },
      {
        heading: 'Memorial Pack and payments',
        paragraphs: [
          'A Memorial Pack is a one-time purchase that unlocks the features listed when you buy it. Payments are handled by our payment provider. If something goes wrong with a payment or a film, contact us and we will help.',
        ],
      },
      {
        heading: 'Changes and liability',
        paragraphs: [
          'We may improve or change the service. We take care of your files, but you should keep your own copy of films you cannot replace. To the extent the law allows, we are not liable for indirect loss.',
        ],
      },
    ],
  },
  cookies: {
    updated: '2026-11-19',
    sections: [
      {
        heading: 'Only the cookies the service needs',
        paragraphs: [
          'MemorialVideo uses a small number of cookies that are strictly necessary to work. We do not use advertising or tracking cookies, so there is no cookie banner to accept.',
        ],
      },
      {
        heading: 'The cookies we set',
        paragraphs: [
          'Language choice: remembers the language you picked.',
          'Active tribute: remembers which tribute you have open.',
          'Account session: keeps you signed in after you sign in.',
          'Guest session: lets a family member who opened an invitation link add memories without an account.',
        ],
      },
    ],
  },
};

/**
 * Dutch drafts of the same pages, sentence by sentence. Like the English text they need a
 * lawyer's review before launch. Languages without a translation show the English text with
 * a note.
 */
export const LEGAL_TRANSLATIONS: Partial<Record<string, Record<LegalPageKey, { updated: string; sections: LegalSection[] }>>> = {
  nl: {
    privacy: {
      updated: '2026-12-04',
      sections: [
        {
          heading: 'Wat we bewaren',
          paragraphs: [
            'Als je een herdenking maakt, bewaren we de naam die je invult, de foto’s, video’s en muziek die je toevoegt, de woorden die je schrijft en de films die daarvan worden gemaakt. Als familieleden via een uitnodigingslink herinneringen toevoegen, bewaren we ook de naam die zij opgeven.',
            'Als je je aanmeldt, bewaren we je e-mailadres, zodat je later bij je herdenkingen terug kunt komen.',
          ],
        },
        {
          heading: 'Wie het kan zien',
          paragraphs: [
            'Herdenkingen zijn standaard privé. Alleen jij en de mensen die je uitnodigt kunnen zien wat erin staat. Niets wordt openbaar getoond, tenzij je zelf kiest om een film te delen.',
            'We verkopen je gegevens niet en gebruiken je foto’s of films niet voor reclame.',
          ],
        },
        {
          heading: 'Wie ons helpt de dienst te draaien',
          paragraphs: [
            'We gebruiken partijen voor hosting en opslag om je bestanden te bewaren, en een betaalpartij (Stripe) als je het herdenkingspakket koopt. Betaalgegevens gaan naar de betaalpartij; wij zien je kaartnummer nooit.',
          ],
        },
        {
          heading: 'Je gegevens verwijderen',
          paragraphs: [
            'Je kunt een herdenking op elk moment verwijderen via de accountpagina. Daarmee verdwijnt de herdenking samen met de foto’s, video’s, geüploade muziek en films. Dit kan niet ongedaan worden gemaakt.',
          ],
        },
        {
          heading: 'Je rechten',
          paragraphs: [
            'Je kunt vragen om de persoonsgegevens die we van je hebben in te zien, te verbeteren, mee te nemen of te wissen, en je kunt bezwaar maken tegen hoe we ze gebruiken. Woon je in de Europese Unie, dan kun je ook een klacht indienen bij je nationale toezichthouder; in Nederland is dat de Autoriteit Persoonsgegevens.',
          ],
        },
      ],
    },
    terms: {
      updated: '2026-12-04',
      sections: [
        {
          heading: 'Wat deze dienst is',
          paragraphs: [
            'MemorialVideo helpt je foto’s, video’s en muziek samen te brengen in een film om iemand te herdenken. Jij bepaalt wat je toevoegt en met wie je het deelt.',
          ],
        },
        {
          heading: 'Wat je toevoegt',
          paragraphs: [
            'Je bevestigt dat je de foto’s, video’s en muziek die je uploadt mag gebruiken, of dat je toestemming hebt van de mensen die de rechten hebben. De inhoud blijft van jou; wij gebruiken die alleen om de dienst voor je te laten werken.',
            'Upload niets wat onwettig is of anderen schaadt.',
          ],
        },
        {
          heading: 'Muziek',
          paragraphs: [
            'Sommige muziek mag niet in een film die je deelt of in het openbaar afspeelt. De app laat zien wanneer een nummer toestemming nodig heeft. Je bent zelf verantwoordelijk voor het gebruik van muziek die je mag gebruiken.',
          ],
        },
        {
          heading: 'Herdenkingspakket en betalingen',
          paragraphs: [
            'Het herdenkingspakket is een eenmalige aankoop die de functies ontgrendelt die bij de aankoop staan vermeld. Betalingen lopen via onze betaalpartij. Gaat er iets mis met een betaling of een film, neem dan contact met ons op; we helpen je graag.',
          ],
        },
        {
          heading: 'Wijzigingen en aansprakelijkheid',
          paragraphs: [
            'We kunnen de dienst verbeteren of aanpassen. We gaan zorgvuldig om met je bestanden, maar bewaar zelf een kopie van films die je niet kwijt wilt. Voor zover de wet dat toestaat, zijn we niet aansprakelijk voor indirecte schade.',
          ],
        },
      ],
    },
    cookies: {
      updated: '2026-12-04',
      sections: [
        {
          heading: 'Alleen de cookies die de dienst nodig heeft',
          paragraphs: [
            'MemorialVideo gebruikt een klein aantal cookies die strikt nodig zijn om te werken. We gebruiken geen advertentie- of volgcookies; daarom is er geen cookiemelding om te accepteren.',
          ],
        },
        {
          heading: 'De cookies die we plaatsen',
          paragraphs: [
            'Taalkeuze: onthoudt welke taal je hebt gekozen.',
            'Actieve herdenking: onthoudt welke herdenking je open hebt.',
            'Accountsessie: houdt je aangemeld nadat je je hebt aangemeld.',
            'Gastsessie: laat een familielid dat een uitnodigingslink heeft geopend herinneringen toevoegen zonder account.',
          ],
        },
      ],
    },
  },
};

/** Every translated language, Dutch included. */
const ALL_TRANSLATIONS: Partial<Record<string, Record<LegalPageKey, { updated: string; sections: LegalSection[] }>>> = {
  ...LEGAL_TRANSLATIONS,
  ...LEGAL_TRANSLATIONS_MORE,
};

export function legalPageFor(page: LegalPageKey, language: string): {
  content: { updated: string; sections: LegalSection[] };
  translated: boolean;
  lang: string;
} {
  const translated = ALL_TRANSLATIONS[language]?.[page];
  if (translated) return { content: translated, translated: true, lang: language };
  return { content: LEGAL_PAGES[page], translated: language === 'en', lang: 'en' };
}

