import { describe, it, expect } from 'vitest';
import {
  getExactAliasVariants,
  getSearchQueryVariants,
  normalizeMarkers,
  normalizeQuery,
  normalizeTitleComparable,
  normalizeTitleKey,
  queryMatches,
  scoreTitleRelevance,
} from '../src/lib/search-normalization';

describe('Arabic normalization', () => {
  it('strips diacritics and tatweel and unifies letter variants', () => {
    expect(normalizeQuery('أَحْمَدُ')).toBe('احمد');
    expect(normalizeQuery('إسلام')).toBe('اسلام');
    expect(normalizeQuery('آخر')).toBe('اخر');
    expect(normalizeQuery('ٱلكتاب')).toBe('الكتاب');
    expect(normalizeQuery('مُصْطَفَى')).toBe('مصطفي');
    expect(normalizeQuery('مدرسة')).toBe('مدرسه');
    expect(normalizeQuery('مدرسة')).toBe(normalizeQuery('مدرسه'));
    expect(normalizeQuery('كـــتاب')).toBe('كتاب');
    expect(normalizeQuery('مؤمن')).toBe('مومن');
    expect(normalizeQuery('سائل')).toBe('سايل');
  });

  it('unifies Arabic-Indic digits and strips punctuation, apostrophes and Latin diacritics', () => {
    expect(normalizeQuery('١٩٨٤')).toBe('1984');
    expect(normalizeQuery('١٢٣٤٥٦٧٨٩٠')).toBe('1234567890');
    expect(normalizeQuery('  Harry   Potter!! ')).toBe('harry potter');
    expect(normalizeQuery("The Kite Runner's")).toBe('the kite runners');
    expect(normalizeQuery('Café')).toBe('cafe');
    expect(normalizeQuery('Dune: Part Two')).toBe('dune part two');
    expect(normalizeQuery('   ')).toBe('');
  });

  it('keeps part / season / volume markers distinct and canonicalizes them', () => {
    expect(normalizeMarkers('part ii')).toBe('part 2');
    expect(normalizeMarkers('book 3')).toBe('book 3');
    expect(normalizeMarkers('volume four')).toBe('volume 4');
    expect(normalizeQuery('الجزء الثاني')).toBe('الجزء الثاني');
    expect(normalizeTitleKey('الجزء الثاني')).toBe('part 2');
    expect(normalizeTitleKey('Dune: Part Two')).toBe('dune part 2');
    expect(normalizeTitleKey('Dune (Part One)')).toBe('dune part 1');
    expect(normalizeTitleKey('Harry Potter (Book 2)')).toBe('harry potter book 2');
    expect(normalizeTitleKey('Breaking Bad Season 4')).toBe('breaking bad season 4');
    expect(normalizeTitleKey('Harry Potter (Book 1)')).not.toBe(normalizeTitleKey('Harry Potter (Book 2)'));
    expect(normalizeTitleKey('Dune')).not.toBe(normalizeTitleKey('Dune Messiah'));
  });

  it('builds a comparable title that drops articles and diacritics', () => {
    expect(normalizeTitleComparable('The Alchemist')).toBe('alchemist');
    expect(normalizeTitleComparable('The Book Thief')).toBe('book thief');
    expect(normalizeTitleComparable('الكتاب')).toBe('كتاب');
  });
});

describe('aliases & transliterations', () => {
  it('expands Arabic queries to English aliases and vice versa', () => {
    const fromArabic = getSearchQueryVariants('الخيميائي');
    expect(fromArabic[0]).toBe('الخيميائي');
    expect(fromArabic).toContain('the alchemist');
    expect(fromArabic).toContain('الكيميائي');

    const fromEnglish = getExactAliasVariants('The Alchemist');
    expect(fromEnglish).toContain(normalizeQuery('الخيميائي'));

    // Diacritic / spelling variants resolve to the same alias group.
    expect(getSearchQueryVariants('الخِيميائي')).toContain('the alchemist');
    expect(getSearchQueryVariants('انترستلر')).toContain('interstellar');
    expect(getExactAliasVariants('إنترستيلر')).toContain('interstellar');
    expect(getSearchQueryVariants('')).toEqual([]);
  });

  it('matches across Arabic/English aliases, transliterations and spelling variants', () => {
    expect(queryMatches('The Alchemist', 'الخيميائي')).toBe(true);
    expect(queryMatches('الخيميائي', 'The Alchemist')).toBe(true);
    expect(queryMatches('Interstellar', 'إنترستيلر')).toBe(true);
    expect(queryMatches('بين النجوم', 'Interstellar')).toBe(true);
    expect(queryMatches('مئة عام من العزلة', 'ميه عام من العزله')).toBe(true);
    expect(queryMatches('مائة عام من العزلة', 'مئة عام من العزلة')).toBe(true);

    const arabicWithDiacritics = 'الْخِيمِيَائِيُّ';
    expect(queryMatches('The Alchemist', arabicWithDiacritics)).toBe(true);
    expect(queryMatches('Harry Potter and the Philosopher’s Stone', 'هاري بوتر')).toBe(true);
    expect(queryMatches('Dune', 'Interstellar')).toBe(false);
    expect(queryMatches('', 'Dune')).toBe(false);
  });
});

describe('Arabic-aware relevance scoring', () => {
  it('scores exact title matches highest and alias matches slightly lower', () => {
    const exact = scoreTitleRelevance('The Alchemist', 'The Alchemist');
    const aliasFromArabic = scoreTitleRelevance('The Alchemist', 'الخيميائي');
    const diacritics = scoreTitleRelevance('The Alchemist', 'The Alchemist');
    const partial = scoreTitleRelevance('Dune Messiah', 'Dune');
    const unrelated = scoreTitleRelevance('Dune Messiah', 'Atomic Habits');

    expect(exact).toBe(110);
    expect(diacritics).toBe(110);
    expect(aliasFromArabic).toBeGreaterThan(90);
    expect(aliasFromArabic).toBeLessThan(exact);
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(aliasFromArabic);
    expect(unrelated).toBe(0);
  });

  it('is diacritic-, alef- and taa-marbuta-insensitive and handles transliteration', () => {
    expect(scoreTitleRelevance('مدرسة الحب', 'مدرسه الحب')).toBe(110);
    expect(scoreTitleRelevance('أحمد', 'احمد')).toBe(110);
    expect(scoreTitleRelevance('مصطفى', 'مصطفي')).toBe(110);
    expect(scoreTitleRelevance('Interstellar', 'انترستيلر')).toBeGreaterThan(90);
    expect(scoreTitleRelevance('الخيميائي', 'The Alchemist')).toBeGreaterThan(90);
    expect(scoreTitleRelevance('', 'Dune')).toBe(0);
  });
});
