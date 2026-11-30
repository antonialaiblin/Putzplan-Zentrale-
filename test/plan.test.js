import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeWeek, mondayOf, berlinNow, itemsFor } from '../src/plan.js';
import { weeklyMessages, fridayMessages } from '../src/messages.js';

const person = (w, key) => w.tasks.find((t) => t.key === key).person;

test('Wochendienst und Putzkraft wie in der Tabelle', () => {
  const expected = [
    ['2026-11-09', false, 'Simon'], ['2026-11-16', true, 'Leo'], ['2026-11-23', false, 'Toni'],
    ['2026-11-30', true, 'Johanna'], ['2026-12-07', false, 'Mo'], ['2026-12-14', true, 'Simon'],
    ['2026-12-21', false, 'Leo'], ['2026-12-28', true, 'Toni'], ['2027-01-04', false, 'Johanna'],
    ['2027-01-11', true, 'Mo'],
    // danach wieder von oben
    ['2027-01-18', false, 'Simon'], ['2027-01-25', true, 'Leo'],
  ];
  for (const [monday, cleaner, who] of expected) {
    const w = computeWeek(monday);
    assert.equal(w.cleaner, cleaner, monday);
    assert.equal(person(w, 'woche'), who, monday);
  }
  assert.equal(computeWeek('2026-11-16').cleanerDay, '2026-11-18');
});

test('Baddienst wie in der Tabelle, nie gleich Wochendienst in der Putzwoche', () => {
  const expected = [
    ['2026-11-09', 'Mo', 'Toni'], ['2026-11-23', 'Simon', 'Johanna'], ['2026-12-07', 'Leo', 'Toni'],
    ['2026-12-21', 'Mo', 'Johanna'], ['2027-01-04', 'Simon', 'Toni'], ['2027-01-18', 'Leo', 'Johanna'],
  ];
  for (const [monday, vorne, hinten] of expected) {
    for (const m of [monday, monday.replace(/\d\d$/, (d) => String(+d + 7).padStart(2, '0'))]) {
      const w = computeWeek(m.length === 10 ? m : monday);
      assert.equal(person(w, 'bad-vorne'), vorne, m);
      assert.equal(person(w, 'bad-hinten'), hinten, m);
    }
    const w = computeWeek(monday);
    assert.ok(w.tasks.find((t) => t.key === 'bad-vorne').cleaningWeek);
    assert.notEqual(person(w, 'woche'), vorne);
    assert.notEqual(person(w, 'woche'), hinten);
  }
  const pk = computeWeek('2026-11-16');
  assert.equal(pk.tasks.find((t) => t.key === 'bad-vorne').items.length, 0);
});

test('Extra-Aufgaben nur ohne Putzkraft, Ausfall schaltet sie ein', () => {
  const ids = (w) => w.tasks[0].items.map((i) => i.id);
  assert.ok(ids(computeWeek('2026-11-09')).includes('kueche'));
  assert.ok(!ids(computeWeek('2026-11-16')).includes('kueche'));
  const a = computeWeek('2026-11-16', { ausfall: true });
  assert.ok(ids(a).includes('kueche'));
  assert.ok(a.tasks.find((t) => t.key === 'bad-hinten').cleaningWeek);
});

test('Tausch, Kühlschrank und Spülbürste', () => {
  const w = computeWeek('2026-11-09', { swaps: { woche: 'Leo' } });
  assert.equal(person(w, 'woche'), 'Leo');
  assert.ok(computeWeek('2026-11-23').tasks.some((t) => t.key === 'kuehlschrank')); // So 29.11.
  assert.ok(!computeWeek('2026-11-16').tasks.some((t) => t.key === 'kuehlschrank'));
  assert.ok(computeWeek('2026-11-30').tasks[0].items.some((i) => i.id === 'spuelbuerste')); // 01.12.
});

test('Berliner Zeit und Montag', () => {
  assert.equal(mondayOf('2026-11-15'), '2026-11-09');
  assert.equal(mondayOf('2026-11-16'), '2026-11-16');
  assert.deepEqual(berlinNow(new Date('2026-11-15T18:00:00Z')), { day: '2026-11-15', dow: 6, hour: 19 });
  assert.deepEqual(berlinNow(new Date('2027-07-04T17:00:00Z')), { day: '2027-07-04', dow: 6, hour: 19 });
});

test('Nachrichten', () => {
  const w = computeWeek('2026-11-16');
  const m = weeklyMessages(w);
  assert.match(m.Leo.body, /Wochendienst/);
  assert.match(m.Mo.body, /Vorderes Bad \+ extra Klo: nur Klopapier/);
  assert.match(m.Leo.body, /Putzkraft kommt Mi 18\.11\./);
  assert.equal(m.Johanna, undefined);

  const w2 = computeWeek('2026-11-09');
  w2.checks = { 'woche:muell': {}, 'bad-vorne:putzen': {} };
  const f = fridayMessages(w2);
  assert.equal(f.Mo, undefined);
  assert.match(f.Toni.body, /Hinteres Bad putzen/);
  assert.doesNotMatch(f.Simon.body, /Müll/);
  assert.match(f.Simon.body, /Pfand/);
  assert.equal(itemsFor(w2, 'Johanna').length, 0);
});

test('Putzkraft-Ausfall: Plan rutscht ab der Folgewoche um eine Woche', () => {
  const aus = ['2026-11-16'];
  const w16 = computeWeek('2026-11-16', { ausfall: true }, aus);
  assert.equal(w16.cleaner, false);
  assert.equal(person(w16, 'woche'), 'Leo');
  // 23.11. ist jetzt wie vorher der 16.11. (Leo, Putzkraft kommt)
  const w23 = computeWeek('2026-11-23', {}, aus);
  assert.equal(person(w23, 'woche'), 'Leo');
  assert.equal(w23.cleaner, true);
  assert.equal(w23.cleanerDay, '2026-11-25');
  const w30 = computeWeek('2026-11-30', {}, aus);
  assert.equal(person(w30, 'woche'), 'Toni');
  assert.equal(w30.cleaner, false);
  // Wochen davor unverändert
  assert.equal(person(computeWeek('2026-11-09', {}, aus), 'woche'), 'Simon');
});

test('Ausfall-Nachricht', async () => {
  const { ausfallMessages } = await import('../src/messages.js');
  const m = ausfallMessages(computeWeek('2026-11-16', { ausfall: true }, ['2026-11-16']));
  assert.match(m.Leo.body, /Wochendienst inkl\. Küche/);
  assert.match(m.Mo.body, /Vorderes Bad \+ extra Klo putzen/);
  assert.match(m.Johanna.body, /ändert sich diese Woche nichts/);
  assert.match(m.Leo.body, /Mi 18\.11\./);
});

import { INITIAL_MEMBERS, addDays } from '../src/plan.js';

test('Urlaub: wer weg ist, wird übersprungen und ist danach dran', () => {
  const absences = [{ person: 'Toni', from: '2026-11-21', to: '2026-12-01' }]; // ganze Woche ab 23.11.
  const ctx = { absences };
  assert.equal(person(computeWeek('2026-11-23', {}, ctx), 'woche'), 'Johanna');
  assert.equal(person(computeWeek('2026-11-30', {}, ctx), 'woche'), 'Toni');
  assert.equal(person(computeWeek('2026-12-07', {}, ctx), 'woche'), 'Mo');
  const w = computeWeek('2026-11-23', {}, ctx);
  assert.deepEqual(w.away, ['Toni']);
  assert.ok(!w.tasks.find((t) => t.key === 'kuehlschrank').items.some((i) => i.person === 'Toni'));
});

test('Neues Mitglied kommt in die Rotation, Ausgezogene fliegen raus', () => {
  const members = [
    ...INITIAL_MEMBERS.map((m) => (m.name === 'Mo' ? { ...m, until: '2026-11-23' } : m)),
    { name: 'Lina', side: 'vorne', since: '2026-11-23', until: null },
  ];
  const ctx = { members };
  const seq = ['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28'].map((m) => person(computeWeek(m, {}, ctx), 'woche'));
  assert.deepEqual(seq, ['Toni', 'Johanna', 'Simon', 'Leo', 'Lina', 'Toni']);
  assert.ok(!computeWeek('2026-11-30', {}, ctx).people.includes('Mo'));
  const vorne = ['2026-11-23', '2026-12-07', '2026-12-21', '2027-01-04'].map((m) => person(computeWeek(m, {}, ctx), 'bad-vorne'));
  assert.ok(vorne.includes('Lina'));
  assert.ok(!vorne.includes('Mo'));
});

test('Ab 4 Tagen weg: wird übersprungen', () => {
  const ctx = { absences: [{ person: 'Toni', from: '2026-11-26', to: '2026-11-29' }] }; // Do–So
  assert.notEqual(person(computeWeek('2026-11-23', {}, ctx), 'woche'), 'Toni');
  assert.equal(person(computeWeek('2026-11-30', {}, ctx), 'woche'), 'Toni');
});

test('4–6 Tage weg: Baddienst bleibt, nur Wochendienst rutscht', () => {
  const ctx = { absences: [{ person: 'Johanna', from: '2026-11-23', to: '2026-11-27' }] }; // Mo–Fr
  assert.equal(person(computeWeek('2026-11-23', {}, ctx), 'bad-hinten'), 'Johanna');
  const ctx2 = { absences: [{ person: 'Johanna', from: '2026-11-30', to: '2026-12-04' }] };
  assert.notEqual(person(computeWeek('2026-11-30', {}, ctx2), 'woche'), 'Johanna');
  assert.equal(person(computeWeek('2026-12-07', {}, ctx2), 'woche'), 'Johanna');
});

test('Johannas Urlaub 18.12.–11.01.: Dienste rutschen, Bad nie an Abwesende', () => {
  const absences = [{ person: 'Johanna', from: '2026-12-18', to: '2027-01-11' }, { person: 'Toni', from: '2026-12-20', to: '2026-12-29' }];
  for (const m of ['2026-12-21', '2026-12-28', '2027-01-04']) {
    const w = computeWeek(m, {}, { absences });
    for (const t of w.tasks) if (t.key !== 'kuehlschrank') assert.notEqual(t.person, 'Johanna', `${m} ${t.key}`);
  }
  assert.equal(person(computeWeek('2027-01-11', {}, { absences }), 'woche'), 'Johanna');
});

test('Nur 3 Tage weg: kein Überspringen', () => {
  const ctx = { absences: [{ person: 'Toni', from: '2026-11-27', to: '2026-11-29' }] }; // Fr–So
  assert.equal(person(computeWeek('2026-11-23', {}, ctx), 'woche'), 'Toni');
});

test('Putzkraft-Termin kann pro Woche verschoben werden', () => {
  const w = computeWeek('2026-11-16', { cleanerDate: '2026-11-20', cleanerTime: '10:30', cleanerConfirmed: true });
  assert.equal(w.plannedCleaner, true);
  assert.equal(w.cleanerDay, '2026-11-20');
  assert.equal(w.cleanerTime, '10:30');
  // Datum außerhalb der Woche wird ignoriert
  assert.equal(computeWeek('2026-11-16', { cleanerDate: '2026-11-30' }).cleanerDay, '2026-11-18');
});

test('Erinnerung am Vortag eines WG-Meetings', async () => {
  const { meetingPrepMessages } = await import('../src/messages.js');
  const m = meetingPrepMessages({ title: 'Party', time: '19:00', topics: [{ text: 'Musik' }], participants: [{ name: 'Leo', ok: true }, { name: 'Simon', ok: true }] });
  assert.deepEqual(Object.keys(m), ['Leo', 'Simon']);
  assert.match(m.Leo.body, /morgen um 19:00 ist WG-Meeting: Party/);
  assert.match(m.Leo.body, /Bisherige Themen: Musik/);
});

test('Putzkraft-Ausfall: Intensivputz bekommt, wer bisher am seltensten dran war', async () => {
  const { simulate } = await import('../src/plan.js');
  // Wie live: 30.11. ist ausgefallen, dadurch wäre am 21.12. Simon mit Putzkraft dran.
  // Leo hatte bis dahin noch keinen Intensivputz.
  const aus = ['2026-11-30', '2026-12-21'];
  const w = computeWeek('2026-12-21', { ausfall: true }, aus);
  assert.equal(w.cleaner, false);
  assert.equal(person(w, 'woche'), 'Leo');
  assert.equal(w.tasks[0].fairFor, 'Simon');
  assert.ok(w.tasks[0].items.some((i) => i.id === 'kueche'));
  // Woche danach: Simon macht seinen Dienst, jetzt mit Putzkraft
  const w2 = computeWeek('2026-12-28', {}, aus);
  assert.equal(person(w2, 'woche'), 'Simon');
  assert.equal(w2.cleaner, true);
  assert.equal(w2.tasks[0].fairFor, null);
  // danach normal weiter
  assert.equal(person(computeWeek('2027-01-04', {}, aus), 'woche'), 'Leo');
  // Ohne Ausfall-Flag in der Woche selbst (z.B. Vorschau) ändert sich nichts an der Anzeige "fairFor"
  assert.equal(computeWeek('2026-12-21', {}, aus).tasks[0].fairFor, null);
  // Niemand macht zweimal direkt hintereinander Wochendienst, auch bei mehreren Ausfällen in Folge
  const many = ['2026-11-30', '2026-12-21', '2026-12-28', '2027-01-04'];
  const plan = simulate({ ausfaelle: many }, '2027-02-01');
  const seq = [...plan.values()].map((a) => a.woche);
  for (let i = 1; i < seq.length; i++) {
    const [m] = [...plan.keys()].slice(i, i + 1);
    if (many.includes(m) && m >= '2026-12-07') assert.notEqual(seq[i], seq[i - 1], m);
  }
});

test('Putzkraft-Ausfall: über ein Jahr hat niemand viel mehr Intensivputz', () => {
  const aus = ['2026-11-30'];
  const cnt = {};
  let k = 0;
  for (let m = '2026-11-09'; m <= '2027-11-29'; m = addDays(m, 7)) {
    if (computeWeek(m, {}, aus).plannedCleaner && m >= '2026-12-07' && ++k % 2 === 0) aus.push(m); // jede 2. Putzkraft fällt aus
    const w = computeWeek(m, { ausfall: aus.includes(m) }, aus);
    if (!w.cleaner) cnt[person(w, 'woche')] = (cnt[person(w, 'woche')] || 0) + 1;
  }
  const v = Object.values(cnt);
  assert.ok(Math.max(...v) - Math.min(...v) <= 2, JSON.stringify(cnt));
});

test('Putzkraft-Ausfall vor dem Stichtag bleibt wie er war', () => {
  const aus = ['2026-11-30'];
  assert.equal(person(computeWeek('2026-11-30', { ausfall: true }, aus), 'woche'), 'Johanna');
  assert.equal(person(computeWeek('2026-12-07', {}, aus), 'woche'), 'Johanna');
});

test('Ausfall-Nachricht nennt die faire Verteilung', async () => {
  const { ausfallMessages } = await import('../src/messages.js');
  const m = ausfallMessages(computeWeek('2026-12-21', { ausfall: true }, ['2026-11-30', '2026-12-21']));
  assert.match(m.Leo.body, /Wochendienst inkl\. Küche/);
  assert.match(m.Leo.body, /am seltensten Intensivputz/);
  assert.match(m.Simon.body, /übernimmt fair verteilt Leo/);
});
