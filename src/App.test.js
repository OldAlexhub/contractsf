import { initialsOf } from './lib/signature';
import { printValue, signingOrder, tasksFor, withKnown, youtubeId } from './lib/api';

test('initials come from the parts of a name people actually initial with', () => {
  expect(initialsOf('Jordan Sample')).toBe('JS');
  expect(initialsOf('Jordan A. Sample Jr.')).toBe('JAS');
  expect(initialsOf('Maria de la Cruz')).toBe('MC');
  expect(initialsOf('José Ángel Núñez')).toBe('JÁN');
  expect(initialsOf('')).toBe('');
});

test('answers print the way they appear on the contract', () => {
  expect(printValue({ type: 'date' }, '2026-12-05')).toBe('12/5/2026');
  expect(printValue({ type: 'time' }, '00:30')).toBe('12:30 AM');
  expect(printValue({ type: 'time' }, '14:05')).toBe('2:05 PM');
  expect(printValue({ type: 'money' }, 24.5)).toBe('24.50');
  expect(printValue({ type: 'number' }, 0)).toBe('0');
});

test('reviewers are only asked about incentives that are in use', () => {
  const at = (id, o) => ({ id, page: 1, x: 0, y: 0, ...o });
  const doc = {
    values: { a: '12' },
    fields: [
      at('a', { fillBy: 'staff', group: 'Incentive 1' }), at('b', { fillBy: 'staff', group: 'Incentive 2' }),
      at('r1', { fillBy: 'countersigner', group: 'Incentive 1' }), at('r2', { fillBy: 'countersigner', group: 'Incentive 2' }),
      at('n', { fillBy: 'countersigner', source: 'countersigner.name' }),
    ],
  };
  expect(tasksFor(doc, 'countersigner').map((f) => f.id)).toEqual(['r1']);
  expect(withKnown(doc.fields, {}, 'countersigner', { 'countersigner.name': 'Casey' })).toEqual({ n: 'Casey' });
});

test('contractors are told only about the documents they were sent', () => {
  const agreement = { branch: 'serviceagreement' };
  const div = (division) => ({ branch: 'schedulea', division });
  expect(signingOrder([agreement])).toBe('the service agreement');
  expect(signingOrder([div(6)])).toBe('the Schedule A for Division 6');
  expect(signingOrder([div(6), div(8)])).toBe('the Schedule A for each division');
  expect(signingOrder([agreement, div(6)])).toBe('the service agreement first, then the Schedule A for your division');
});

test('any kind of YouTube link gives the same video', () => {
  const links = ['https://www.youtube.com/watch?v=owo7swETcdI', 'https://youtu.be/owo7swETcdI?t=5', 'https://www.youtube.com/watch?app=desktop&v=owo7swETcdI&t=3s', 'https://www.youtube.com/embed/owo7swETcdI'];
  links.forEach((l) => expect(youtubeId(l)).toBe('owo7swETcdI'));
  expect(youtubeId('')).toBeNull();
  expect(youtubeId('https://example.com/video')).toBeNull();
});
