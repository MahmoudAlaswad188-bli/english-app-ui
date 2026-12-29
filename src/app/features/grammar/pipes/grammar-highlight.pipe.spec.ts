import { describe, expect, it } from 'vitest';
import { GrammarHighlightPipe } from './grammar-highlight.pipe';

describe('GrammarHighlightPipe', () => {
  const pipe = new GrammarHighlightPipe();

  it('يميز التركيب المستهدف داخل الجملة كمقطع مستقل دون تعديل بقية النص', () => {
    const result = pipe.transform('His wife had been a good cook.', 'had been');

    expect(result).toEqual([
      { text: 'His wife ', highlighted: false },
      { text: 'had been', highlighted: true },
      { text: ' a good cook.', highlighted: false },
    ]);
  });

  it('يطابق التركيب دون حساسية لحالة الأحرف مع الحفاظ على حالة أحرف الجملة الأصلية', () => {
    const result = pipe.transform('Had been waiting for hours.', 'had been');

    expect(result).toEqual([
      { text: 'Had been', highlighted: true },
      { text: ' waiting for hours.', highlighted: false },
    ]);
  });

  it('يميز جميع التكرارات عند ورود التركيب أكثر من مرة في نفس الجملة', () => {
    const result = pipe.transform('She used to read, and he used to write.', 'used to');

    expect(result).toEqual([
      { text: 'She ', highlighted: false },
      { text: 'used to', highlighted: true },
      { text: ' read, and he ', highlighted: false },
      { text: 'used to', highlighted: true },
      { text: ' write.', highlighted: false },
    ]);
  });

  it('يهرّب محارف Regex الخاصة بأمان دون استثناءات', () => {
    const result = pipe.transform('What if (you + I) try again?', '(you + I)');

    expect(result).toEqual([
      { text: 'What if ', highlighted: false },
      { text: '(you + I)', highlighted: true },
      { text: ' try again?', highlighted: false },
    ]);
  });

  it('يعيد الجملة كاملةً كمقطع غير مميّز عند عدم التطابق أو فراغ التركيب، ومصفوفة فارغة عند فراغ الجملة', () => {
    expect(pipe.transform('', 'had been')).toEqual([]);
    expect(pipe.transform('His wife had been a good cook.', '   ')).toEqual([
      { text: 'His wife had been a good cook.', highlighted: false },
    ]);
    expect(pipe.transform('His wife had been a good cook.', 'would have')).toEqual([
      { text: 'His wife had been a good cook.', highlighted: false },
    ]);
  });

  it('يبقي وسوم HTML كنص عادي داخل المقاطع دون تحويلها إلى HTML', () => {
    const result = pipe.transform('Use <script>alert(1)</script> carefully.', '<script>');

    expect(result).toEqual([
      { text: 'Use ', highlighted: false },
      { text: '<script>', highlighted: true },
      { text: 'alert(1)</script> carefully.', highlighted: false },
    ]);
  });
});