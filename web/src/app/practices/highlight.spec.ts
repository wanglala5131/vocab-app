import { highlight } from './highlight';

describe('highlight', () => {
  it('marks every part', () => {
    expect(highlight('雨を降るます。', ['を', '降るます'])).toEqual([
      { text: '雨', marked: false },
      { text: 'を', marked: true },
      { text: '降るます', marked: true },
      { text: '。', marked: false },
    ]);
  });

  it('parts out of order still land in place', () => {
    const marked = highlight('I have went in school', ['in', 'have went'])
      .filter((s) => s.marked)
      .map((s) => s.text);
    expect(marked).toEqual(['have went', 'in']);
  });

  it('the same text twice: the second one takes the next place', () => {
    expect(highlight('a b a', ['a', 'a']).filter((s) => s.marked)).toHaveLength(2);
  });

  it('a part that is not in the text is skipped', () => {
    expect(highlight('hello', ['xyz', ''])).toEqual([{ text: 'hello', marked: false }]);
  });
});
