// Original fictional practice pages. No real learner content lives in this repo.

export type WorkLine = {
  text: string;
  note?: string;
  // The tutor marks the first line where the thinking changes direction.
  marked?: boolean;
  struck?: boolean;
};

export type Lesson = {
  key: LessonKey;
  number: string;
  unit: string;
  title: string;
  heading: string;
  question: string;
  given: { whole: number; noun: string };
  parts: [
    { n: number; d: number; label: string },
    { n: number; d: number; label: string },
  ];
  answer: number;
  wrongWholeAnswer: number;
  working: WorkLine[];
  independent: boolean;
};

export type LessonKey = 'stickers' | 'buns' | 'ribbon';

export const lessons: Record<LessonKey, Lesson> = {
  stickers: {
    key: 'stickers',
    number: '01',
    unit: 'Unit 4 · Fractions of a remainder',
    title: 'Mei’s stickers',
    heading: 'Every fraction has a whole.',
    question:
      'Mei had 240 stickers. She gave 1/4 of them to her brother. She then gave 2/5 of the remaining stickers to her friend. How many stickers did Mei have left?',
    given: { whole: 240, noun: 'stickers' },
    parts: [
      { n: 1, d: 4, label: 'brother' },
      { n: 2, d: 5, label: 'friend' },
    ],
    answer: 108,
    wrongWholeAnswer: 84,
    working: [
      { text: '1/4 × 240 = 60', note: 'brother' },
      { text: '240 − 60 = 180', note: 'left after brother' },
      { text: '2/5 × 240 = 96', note: 'friend', marked: true },
      { text: '180 − 96 = 84' },
      { text: 'Mei had 84 stickers left.' },
    ],
    independent: false,
  },
  buns: {
    key: 'buns',
    number: '02',
    unit: 'Unit 4 · Fractions of a remainder',
    title: 'The bakery tray',
    heading: 'A new page. Your turn.',
    question:
      'A baker made 360 buns. He sold 1/3 of them in the morning and 3/4 of the remaining buns in the afternoon. How many buns were left at closing time?',
    given: { whole: 360, noun: 'buns' },
    parts: [
      { n: 1, d: 3, label: 'morning' },
      { n: 3, d: 4, label: 'afternoon' },
    ],
    answer: 60,
    wrongWholeAnswer: -30,
    working: [],
    independent: true,
  },
  ribbon: {
    key: 'ribbon',
    number: '03',
    unit: 'Unit 4 · Fractions of a remainder',
    title: 'Ribbon for the fair',
    heading: 'One more, on your own.',
    question:
      'Farah had 300 cm of ribbon. She used 2/5 of it for a banner and 1/3 of the remaining ribbon for bows. How much ribbon did she have left?',
    given: { whole: 300, noun: 'cm' },
    parts: [
      { n: 2, d: 5, label: 'banner' },
      { n: 1, d: 3, label: 'bows' },
    ],
    answer: 120,
    wrongWholeAnswer: 80,
    working: [],
    independent: true,
  },
};

export const lessonOrder: LessonKey[] = ['stickers', 'buns', 'ribbon'];

export function isLessonKey(value: string): value is LessonKey {
  return value in lessons;
}

export const concepts = [
  {
    key: 'whole',
    name: 'The whole',
    line: 'Every fraction is a fraction of something. Name it before you multiply.',
  },
  {
    key: 'remainder',
    name: 'The remainder',
    line: 'After a part is taken, what is left becomes the new whole.',
  },
  {
    key: 'units',
    name: 'Equal units',
    line: 'Cut only what is left until every small unit is the same size.',
  },
] as const;
