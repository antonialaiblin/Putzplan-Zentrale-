import { itemsFor } from './plan.js';
import { tr } from '../public/i18n.js';

// Jede Funktion bekommt optional `langs` = { Name: 'de' | 'en' } und schreibt jeder Person in ihrer Sprache.
const langOf = (langs, p) => (langs && ['en', 'sv'].includes(langs[p]) ? langs[p] : 'de');
const pick = (lang) => (de, en, sv) => (lang === 'en' ? en : lang === 'sv' ? sv ?? en : de);

const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "16.11." bzw. "16 Nov" */
const MON_SV = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
export const ddmm = (s, lang = 'de') => (lang === 'en' ? `${+s.slice(8, 10)} ${MON_EN[+s.slice(5, 7) - 1]}` : lang === 'sv' ? `${+s.slice(8, 10)} ${MON_SV[+s.slice(5, 7) - 1]}` : `${s.slice(8, 10)}.${s.slice(5, 7)}.`);
const WD = { de: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], sv: ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'] };
const wd = (s, lang) => WD[lang][new Date(`${s}T12:00:00Z`).getUTCDay()];
/** "Do 13.11. um 10:00" / "Thu 13 Nov at 10:00" */
export const cleanerWhen = (week, lang = 'de') =>
  `${wd(week.cleanerDay, lang)} ${ddmm(week.cleanerDay, lang)}${week.cleanerTime ? `${{ en: ' at', sv: ' kl.' }[lang] || ' um'} ${week.cleanerTime}` : ''}`;
/** Wochentag + Datum, z.B. "Fr. 13.11." / "Fri 13 Nov" */
export const dayLabel = (d, lang = 'de') => (lang === 'de' ? `${wd(d, 'de')}. ${ddmm(d, 'de')}` : `${wd(d, lang)} ${ddmm(d, lang)}`);

/** Sonntags-Nachricht pro Person für die kommende Woche. */
export function weeklyMessages(week, langs) {
  const msgs = {};
  for (const person of week.people) {
    const lang = langOf(langs, person);
    const L = pick(lang);
    const lines = [];
    for (const t of week.tasks) {
      if (t.key === 'woche' && t.person === person) {
        lines.push(week.cleaner ? L('Wochendienst', 'weekly duty', `veckotjänst`) : L('Wochendienst inkl. Küche + Flure', 'weekly duty incl. kitchen + hallways', `veckotjänst inkl. kök + hallar`));
      }
      if (t.key.startsWith('bad-') && t.person === person) {
        lines.push(t.cleaningWeek ? L(`${t.title} putzen`, `clean ${tr(t.title, 'en').toLowerCase()}`, `städa ${tr(t.title, 'sv').toLowerCase()}`) : L(`${t.title}: nur Klopapier`, `${tr(t.title, 'en')}: toilet paper only`, `${tr(t.title, 'sv')}: bara toapapper`));
      }
      if (t.key === 'kuehlschrank') lines.push(L('Kühlschrankfach bis Sonntag', 'your fridge shelf by Sunday', `din kylskåpshylla senast söndag`));
    }
    if (!lines.length) continue;
    const info = week.cleaner
      ? L(` Putzkraft kommt ${cleanerWhen(week)}.`, ` The cleaner comes ${cleanerWhen(week, 'en')}.`, ` Städhjälpen kommer ${cleanerWhen(week, 'sv')}.`)
      : week.ausfall ? L(' Putzkraft fällt aus, also Intensivputz.', ' The cleaner is cancelled, so it is a deep clean.', ` Städhjälpen är inställd, så det blir storstäd.`) : '';
    msgs[person] = {
      title: L(`Putzplan ab Mo ${ddmm(week.monday)}`, `Cleaning rota from Mon ${ddmm(week.monday, 'en')}`, `Städschema från mån ${ddmm(week.monday, 'sv')}`),
      body: L(`Hey ${person}, ab morgen bist du dran mit: ${lines.join(', ')}.${info}`, `Hey ${person}, from tomorrow it's your turn for: ${lines.join(', ')}.${info}`, `Hej ${person}, från i morgon är det din tur för: ${lines.join(', ')}.${info}`),
    };
  }
  return msgs;
}

/** Freitags-Erinnerung pro Person an noch nicht abgehakte Aufgaben. */
export function fridayMessages(week, langs) {
  const msgs = {};
  for (const person of week.people) {
    const lang = langOf(langs, person);
    const L = pick(lang);
    const open = itemsFor(week, person).filter((x) => !week.checks[x.checkKey]).map((x) => tr(x.item.short, lang));
    if (!open.length) continue;
    msgs[person] = {
      title: L('Noch offen im Putzplan ⏰', 'Still open on the cleaning rota ⏰', `Fortfarande kvar i städschemat ⏰`),
      body: L(`Hey ${person}, bis Sonntag noch zu erledigen: ${open.join(', ')}. Bitte auf der Seite abhaken, wenn's erledigt ist.`,
        `Hey ${person}, still to do by Sunday: ${open.join(', ')}. Please tick it off in the app when it's done.`, `Hej ${person}, kvar att göra till söndag: ${open.join(', ')}. Bocka av i appen när det är klart.`),
    };
  }
  return msgs;
}

/** Sofort-Nachricht an alle, wenn jemand einträgt, dass die Putzkraft ausfällt. */
export function ausfallMessages(week, langs, current = week.monday) {
  const msgs = {};
  const now = week.monday <= current;
  for (const person of week.people) {
    const lang = langOf(langs, person);
    const L = pick(lang);
    const when = L(`am ${cleanerWhen(week)}`, `on ${cleanerWhen(week, 'en')}`, `den ${cleanerWhen(week, 'sv')}`);
    const wk = now ? L('Diese Woche', 'This week', 'Den här veckan') : L(`In der Woche ab ${ddmm(week.monday)}`, `In the week of ${ddmm(week.monday, "en")}`, `Veckan från ${ddmm(week.monday, "sv")}`);
    const wkLow = now ? L('diese Woche', 'this week', 'den här veckan') : L('in der Woche', 'that week', 'den veckan');
    const after = now ? L('Ab nächster Woche', 'From next week', 'Från nästa vecka') : L('Ab der Woche danach', 'From the week after', 'Från veckan efter');
    const afterLow = now ? L('ab nächster Woche', 'from next week', 'från nästa vecka') : L('ab der Woche danach', 'from the week after', 'från veckan efter');
    const mine = [];
    for (const t of week.tasks) {
      if (t.person !== person) continue;
      if (t.key === 'woche') mine.push(L('Wochendienst inkl. Küche + Flure', 'weekly duty incl. kitchen + hallways', `veckotjänst inkl. kök + hallar`));
      if (t.key.startsWith('bad-')) mine.push(L(`${t.title} putzen`, `clean ${tr(t.title, 'en').toLowerCase()}`, `städa ${tr(t.title, 'sv').toLowerCase()}`));
    }
    const w = week.tasks.find((t) => t.key === 'woche');
    const fair = w && w.fairFor
      ? w.person === person
        ? L(` Du hattest bisher am seltensten Intensivputz, darum bist du diesmal dran. ${w.fairFor} macht den Wochendienst dafür in der Woche danach.`,
          ` You've had the fewest deep cleans so far, so it's your turn this time. ${w.fairFor} does the weekly duty the week after instead.`,
          ` Du har haft minst storstäd hittills, så det är din tur den här gången. ${w.fairFor} tar veckotjänsten veckan efter i stället.`)
        : w.fairFor === person
          ? L(` Den Intensivputz übernimmt fair verteilt ${w.person} (hatte bisher am seltensten). Deinen Wochendienst machst du in der Woche danach, dann mit Putzkraft.`,
            ` To keep it fair, ${w.person} does the deep clean (has had the fewest so far). You do your weekly duty the week after, with the cleaner.`,
            ` För att det ska vara rättvist tar ${w.person} storstädningen (har haft minst hittills). Du tar din veckotjänst veckan efter, med städhjälp.`)
          : ''
      : '';
    msgs[person] = {
      title: L('Putzkraft fällt aus ⚠️', 'Cleaner cancelled ⚠️', `Städhjälpen inställd ⚠️`),
      body: (mine.length
        ? L(`Hey ${person}, die Putzkraft kommt ${when} nicht. ${wk} putzen wir selbst, du bist dran mit: ${mine.join(', ')}. ${after} rutscht der Plan um eine Woche.`,
          `Hey ${person}, the cleaner is not coming ${when}. ${wk} we clean ourselves, you're on: ${mine.join(', ')}. ${after} the rota moves back one week.`, `Hej ${person}, städhjälpen kommer inte ${when}. ${wk} städar vi själva, du har: ${mine.join(', ')}. ${after} flyttas schemat en vecka.`)
        : L(`Hey ${person}, die Putzkraft kommt ${when} nicht. Für dich ändert sich ${wkLow} nichts, aber ${afterLow} rutscht der Plan um eine Woche.`,
          `Hey ${person}, the cleaner is not coming ${when}. Nothing changes for you ${wkLow}, but ${afterLow} the rota moves back one week.`, `Hej ${person}, städhjälpen kommer inte ${when}. För dig ändras inget ${wkLow}, men ${afterLow} flyttas schemat en vecka.`)) + fair,
    };
  }
  return msgs;
}

/** Am Vortag eines WG-Meetings an alle Teilnehmenden: Themen vorbereiten. */
export function meetingPrepMessages(ev, langs) {
  const msgs = {};
  const topics = (ev.topics || []).map((t) => t.text);
  for (const p of ev.participants) {
    const L = pick(langOf(langs, p.name));
    const named = ev.title && ev.title !== 'WG-Meeting';
    const list = topics.length
      ? L(` Bisherige Themen: ${topics.slice(0, 5).join(', ')}${topics.length > 5 ? ' …' : ''}.`, ` Topics so far: ${topics.slice(0, 5).join(', ')}${topics.length > 5 ? ' …' : ''}.`, ` Ämnen hittills: ${topics.slice(0, 5).join(', ')}${topics.length > 5 ? ' …' : ''}.`)
      : L(' Noch keine Themen eingetragen.', ' No topics yet.', ` Inga ämnen än.`);
    msgs[p.name] = {
      title: L('Morgen WG-Meeting 🗣️', 'Flat meeting tomorrow 🗣️', `Husmöte i morgon 🗣️`),
      body: L(`Hey ${p.name}, morgen${ev.time ? ` um ${ev.time}` : ''} ist ${named ? `WG-Meeting: ${ev.title}` : 'WG-Meeting'}. Überleg dir schon mal, was du ansprechen willst, und trag deine Themen in der App ein.${list}`,
        `Hey ${p.name}, tomorrow${ev.time ? ` at ${ev.time}` : ''} there's a flat meeting${named ? `: ${ev.title}` : ''}. Think about what you'd like to bring up and add your topics in the app.${list}`, `Hej ${p.name}, i morgon${ev.time ? ` at ${ev.time}` : ''} är det husmöte${named ? `: ${ev.title}` : ''}. Fundera på vad du vill ta upp och lägg till dina ämnen i appen.${list}`),
      url: '/#kalender',
    };
  }
  return msgs;
}

/** Montags an die/den Putzkraft-Zuständige:n: Kommt sie diese Woche? */
export function cleanerAskMessage(week, contact, lang = 'de') {
  const L = pick(lang);
  return {
    title: L('Kommt die Putzkraft diese Woche? 🧹', 'Is the cleaner coming this week? 🧹', `Kommer städhjälpen den här veckan? 🧹`),
    body: L(`Hey ${contact}, laut Plan kommt die Putzkraft ${cleanerWhen(week)}. Stimmt das? Tipp hier, um Tag und Uhrzeit einzutragen oder einen Ausfall zu melden.`,
      `Hey ${contact}, according to the plan the cleaner comes ${cleanerWhen(week, 'en')}. Is that right? Tap here to enter the day and time or to report a cancellation.`, `Hej ${contact}, enligt planen kommer städhjälpen ${cleanerWhen(week, 'sv')}. Stämmer det? Tryck här för att fylla i dag och tid eller anmäla att den är inställd.`),
    url: '/#plan',
  };
}

/** An alle, wenn der Putzkraft-Termin eingetragen oder geändert wurde. */
export function cleanerVisitMessages(week, by, langs) {
  const msgs = {};
  for (const person of week.people) {
    if (person === by) continue;
    const L = pick(langOf(langs, person));
    msgs[person] = {
      title: L('Putzkraft-Termin 🧹', 'Cleaner appointment 🧹', `Tid för städhjälpen 🧹`),
      body: L(`Die Putzkraft kommt diese Woche ${cleanerWhen(week)}${by ? ` (eingetragen von ${by})` : ''}.`,
        `The cleaner comes this week on ${cleanerWhen(week, 'en')}${by ? ` (added by ${by})` : ''}.`, `Städhjälpen kommer den här veckan ${cleanerWhen(week, 'sv')}${by ? ` (tillagt av ${by})` : ''}.`),
      url: '/#plan',
    };
  }
  return msgs;
}
