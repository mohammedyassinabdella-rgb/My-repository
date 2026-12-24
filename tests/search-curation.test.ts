import { describe, it, expect } from 'vitest';
import type { SearchResult } from '../src/types';
import {
  analyzeTitle,
  curateResults,
  dedupeResults,
  groupSearchResults,
  isSameEdition,
  rankResults,
  scoreCreatorRelevance,
  scoreResult,
  titlesAreAliases,
} from '../src/lib/search-curation';

let counter = 0;

function result(overrides: Partial<SearchResult> & Pick<SearchResult, 'title'>): SearchResult {
  counter += 1;
  const { title, ...rest } = overrides;
  return {
    externalId: `r-${counter}`,
    mediaType: 'book',
    title,
    creator: 'Unknown',
    cover: '',
    genre: 'عام',
    source: 'openlibrary',
    ...rest,
  };
}

describe('title analysis', () => {
  it('keeps part / season / volume markers in the work key', () => {
    const hp1 = analyzeTitle('Harry Potter (Book 1)');
    const hp2 = analyzeTitle('Harry Potter (Book 2)');
    expect(hp2.hasPartMarker).toBe(true);
    expect(hp2.partNumber).toBe(2);
    expect(hp2.workKey).toBe('harry potter book 2');
    expect(hp1.workKey).not.toBe(hp2.workKey);

    expect(analyzeTitle('Dune: Part Two').workKey).toBe('dune part 2');
    expect(analyzeTitle('Dune: Part One').workKey).toBe('dune part 1');
    expect(analyzeTitle('Dune: Part One').workKey).not.toBe(analyzeTitle('Dune: Part Two').workKey);

    expect(analyzeTitle('Breaking Bad (Season 5)').workKey).toBe('breaking bad season 5');
    expect(analyzeTitle('Breaking Bad Season 2').workKey).toBe('breaking bad season 2');
  });

  it('strips generic qualifiers and edition suffixes into the work key', () => {
    const anniversary = analyzeTitle('The Alchemist: 25th Anniversary Edition');
    expect(anniversary.workKey).toBe('the alchemist');
    expect(anniversary.hasEditionMarker).toBe(true);
    expect(anniversary.fullKey).not.toBe('the alchemist');
    expect(anniversary.fullKey).toBe('the alchemist 25th anniversary edition');

    expect(analyzeTitle('Dune (1984 film)').workKey).toBe('dune');
    expect(analyzeTitle('Dune (novel)').workKey).toBe('dune');
    expect(analyzeTitle('Dune').workKey).toBe('dune');
    expect(analyzeTitle('Dune Messiah').workKey).toBe('dune messiah');
  });
});

describe('edition-safe dedupe', () => {
  it('merges duplicate same-edition results from different providers and keeps richer fields', () => {
    const openLibrary = result({
      title: 'Dune',
      creator: 'Frank Herbert',
      year: 1965,
      source: 'openlibrary',
      description: 'short',
      externalRating: 8.4,
    });
    const googleBooks = result({
      title: 'Dune',
      creator: 'Frank Herbert',
      year: 1965,
      source: 'googlebooks',
      description: 'a much longer description',
      cover: '/covers/dune.jpg',
      pages: 412,
    });

    const merged = dedupeResults([openLibrary, googleBooks]);
    expect(merged).toHaveLength(1);
    expect(merged[0].source).toBe('openlibrary');
    expect(merged[0].description).toBe('a much longer description');
    expect(merged[0].cover).toBe('/covers/dune.jpg');
    expect(merged[0].pages).toBe(412);
    expect(merged[0].externalRating).toBe(8.4);
  });

  it('retains sequels, parts, seasons and multi-volume entries', () => {
    const dune = result({ title: 'Dune', creator: 'Frank Herbert', year: 1965 });
    const messiah = result({ title: 'Dune Messiah', creator: 'Frank Herbert', year: 1969 });
    expect(dedupeResults([dune, messiah]).map((r) => r.title)).toEqual(['Dune', 'Dune Messiah']);

    const hp1 = result({ title: 'Harry Potter (Book 1)', creator: 'J.K. Rowling' });
    const hp2 = result({ title: 'Harry Potter (Book 2)', creator: 'J.K. Rowling' });
    expect(isSameEdition(hp1, hp2)).toBe(false);
    expect(dedupeResults([hp1, hp2])).toHaveLength(2);
    const hpGroups = groupSearchResults([hp1, hp2]);
    expect(hpGroups).toHaveLength(2);
    expect(hpGroups.every((group) => group.variants.length === 0)).toBe(true);

    const part1 = result({ title: 'Dune: Part One', mediaType: 'movie', creator: 'Denis Villeneuve', year: 2021 });
    const part2 = result({ title: 'Dune: Part Two', mediaType: 'movie', creator: 'Denis Villeneuve', year: 2024 });
    expect(dedupeResults([part1, part2])).toHaveLength(2);
    const partGroups = groupSearchResults([part1, part2]);
    expect(partGroups).toHaveLength(2);
    expect(partGroups.every((group) => group.variants.length === 0)).toBe(true);

    const bb = result({ title: 'Breaking Bad', mediaType: 'series', creator: 'Vince Gilligan', year: 2008 });
    const season2 = result({ title: 'Breaking Bad Season 2', mediaType: 'series', creator: 'Vince Gilligan', year: 2009 });
    const season5 = result({ title: 'Breaking Bad (Season 5)', mediaType: 'series', creator: 'Vince Gilligan', year: 2013 });
    expect(dedupeResults([bb, season2, season5])).toHaveLength(3);
    const seasonGroups = groupSearchResults([bb, season2, season5]);
    expect(seasonGroups).toHaveLength(3);
    expect(seasonGroups.every((group) => group.variants.length === 0)).toBe(true);

    // The same season from two providers still dedupes into one entry.
    const season2Dup = result({ title: 'Breaking Bad Season 2', mediaType: 'series', creator: 'Vince Gilligan', year: 2009, source: 'tvmaze' });
    expect(dedupeResults([season2, season2Dup])).toHaveLength(1);
  });

  it('retains editions/remakes and groups them as variants instead of dropping them', () => {
    const first = result({ title: 'The Alchemist', creator: 'Paulo Coelho', year: 1988, cover: '/covers/the-alchemist.jpg' });
    const reprint = result({ title: 'The Alchemist', creator: 'Paulo Coelho', year: 2006, source: 'googlebooks' });
    const anniversary = result({
      title: 'The Alchemist: 25th Anniversary Edition',
      creator: 'Paulo Coelho',
      year: 1988,
      description: 'annotated edition',
    });

    const deduped = dedupeResults([first, reprint, anniversary]);
    expect(deduped).toHaveLength(3);

    const groups = groupSearchResults(deduped);
    expect(groups).toHaveLength(1);
    expect(groups[0].primary.title).toBe('The Alchemist');
    expect(groups[0].members).toHaveLength(3);
    expect(groups[0].variants).toHaveLength(2);
    expect(groups[0].years).toEqual([1988, 2006]);
    const ids = new Set(groups.flatMap((group) => group.members.map((m) => m.externalId)));
    expect(ids.size).toBe(3);
  });

  it('keeps remakes of screen works and groups them together', () => {
    const dune1984 = result({ title: 'Dune', mediaType: 'movie', creator: 'David Lynch', year: 1984 });
    const dune2021 = result({ title: 'Dune', mediaType: 'movie', creator: 'Denis Villeneuve', year: 2021 });

    expect(isSameEdition(dune1984, dune2021)).toBe(false);
    const deduped = dedupeResults([dune1984, dune2021]);
    expect(deduped).toHaveLength(2);

    const groups = groupSearchResults(deduped);
    expect(groups).toHaveLength(1);
    expect(groups[0].variants).toHaveLength(1);
    expect(groups[0].years).toEqual([1984, 2021]);
  });

  it('never merges different authors under the same exact book title (or groups them)', () => {
    const coelho = result({ title: 'The Alchemist', creator: 'Paulo Coelho', year: 1988 });
    const namesake = result({ title: 'The Alchemist', creator: 'Ben Jonson', year: 1988 });

    expect(dedupeResults([coelho, namesake])).toHaveLength(2);
    expect(groupSearchResults([coelho, namesake])).toHaveLength(2);
  });

  it('merges known AR/EN aliases of the same edition but keeps different-year editions separate', () => {
    expect(titlesAreAliases('The Alchemist', 'الخيميائي')).toBe(true);
    expect(titlesAreAliases('Dune', 'Dune Messiah')).toBe(false);

    const english = result({ title: 'The Alchemist', creator: 'Paulo Coelho', year: 1988 });
    const arabic = result({ title: 'الخيميائي', creator: 'باولو كويلو', year: 1988, source: 'googlebooks' });
    const merged = dedupeResults([english, arabic]);
    expect(merged).toHaveLength(1);
    expect(merged[0].title).toBe('The Alchemist');

    const otherEdition = result({ title: 'الخيميائي', creator: 'باولو كويلو', year: 2015 });
    const kept = dedupeResults([english, otherEdition]);
    expect(kept).toHaveLength(2);

    // Same work key via alias → one group, other edition shown as a variant.
    const groups = groupSearchResults(kept);
    expect(groups).toHaveLength(1);
    expect(groups[0].variants).toHaveLength(1);

    // Cross-language aliases must not merge unrelated authors who happen to
    // share a title and year (e.g. a namesake "The Alchemist" from 1988).
    const namesake = result({ title: 'The alchemist', creator: 'Livraga Rizzi, Jorge A.', year: 1988 });
    const arabicWiki = result({ title: 'الخيميائي', creator: 'باولو كويلو', year: 1988, source: 'wikipedia' });
    expect(dedupeResults([namesake, arabicWiki])).toHaveLength(2);
    expect(groupSearchResults([namesake, arabicWiki])).toHaveLength(2);
  });

  it('does not merge the same title across different media types', () => {
    const book = result({ title: 'Dune', mediaType: 'book', creator: 'Frank Herbert', year: 1965 });
    const movie = result({ title: 'Dune', mediaType: 'movie', creator: 'Denis Villeneuve', year: 2021 });
    expect(isSameEdition(book, movie)).toBe(false);
    expect(dedupeResults([book, movie])).toHaveLength(2);
    expect(groupSearchResults([book, movie])).toHaveLength(2);
  });
});

describe('Arabic-aware ranking & curation', () => {
  it('ranks alias matches and creator matches above unrelated results', () => {
    const alchemist = result({ title: 'The Alchemist', creator: 'Paulo Coelho', year: 1988 });
    const migration = result({ title: 'موسم الهجرة إلى الشمال', creator: 'الطيب صالح', year: 1966 });
    const dune = result({ title: 'Dune', creator: 'Frank Herbert', year: 1965 });

    const ranked = rankResults([migration, dune, alchemist], 'الخيميائي');
    expect(ranked[0].title).toBe('The Alchemist');
    expect(ranked[0]._score).toBeGreaterThan(ranked[1]._score ?? 0);

    const byMahfouz = result({ title: 'بين القصرين', creator: 'نجيب محفوظ', year: 1956 });
    const byOther = result({ title: 'رواية أخرى', creator: 'كاتب تاني', year: 2000 });
    const creatorRanked = rankResults([byOther, byMahfouz], 'نجيب محفوظ');
    expect(creatorRanked[0].title).toBe('بين القصرين');
    expect(scoreCreatorRelevance('نجيب محفوظ', 'نجيب محفوظ')).toBe(18);
    expect(scoreCreatorRelevance('Paulo Coelho', 'الخيميائي')).toBe(0);

    const scored = scoreResult(alchemist, 'الخيميائي');
    expect(scored).toBeGreaterThan(90);
    expect(scored).toBeLessThan(scoreResult(alchemist, 'The Alchemist'));
  });

  it('curates without dropping entries and orders primaries before variants', () => {
    const exactDune = result({ title: 'Dune', creator: 'Frank Herbert', year: 1965, cover: '/d.jpg' });
    const reprintDune = result({ title: 'Dune', creator: 'Frank Herbert', year: 1990 });
    const messiah = result({ title: 'Dune Messiah', creator: 'Frank Herbert', year: 1969 });

    const curated = curateResults([messiah, reprintDune, exactDune], 'Dune');
    expect(curated).toHaveLength(3);
    expect(curated.map((r) => r.title)).toEqual(['Dune', 'Dune Messiah', 'Dune']);
    expect(curated[2].externalId).toBe(reprintDune.externalId);

    // Limit is applied after ordering (so variants do not push primaries out).
    expect(curateResults([messiah, reprintDune, exactDune], 'Dune', 2).map((r) => r.title)).toEqual([
      'Dune',
      'Dune Messiah',
    ]);
  });

  it('ranks the curated starter-catalog work above same-titled books by unrelated authors', () => {
    const unrelated = result({
      title: 'The Alchemist',
      creator: 'Ben Jonson',
      year: 1612,
      cover: '/covers/other.jpg',
      description: 'a play',
      pages: 206,
    });
    const canonical = result({
      title: 'The Alchemist',
      creator: 'Paulo Coelho',
      year: 1988,
      cover: '/covers/alchemist.jpg',
      description: 'the novel',
      pages: 208,
      source: 'seed',
    });
    const ranked = rankResults([unrelated, canonical], 'The Alchemist');
    expect(ranked[0].source).toBe('seed');
    expect(ranked[0]._score).toBeGreaterThan(ranked[1]._score ?? 0);
    // The boost is only a tie-breaker for equal relevance — not a license to
    // push loosely related seed entries above exact matches.
    const exactRemote = result({ title: 'The Alchemist', creator: 'Paulo Coelho', year: 2003, cover: '/c.jpg' });
    expect(rankResults([canonical, exactRemote], 'The Alchemist')[0].source).toBe('seed');
    const looseSeed = result({ title: 'Dune', creator: 'Frank Herbert', source: 'seed', cover: '/d.jpg' });
    const exactOther = result({ title: 'Dune Messiah', creator: 'Frank Herbert', cover: '/m.jpg' });
    expect(rankResults([looseSeed, exactOther], 'Dune Messiah')[0].title).toBe('Dune Messiah');
  });

  it('grouping never loses entries: every input result lands in exactly one group member list', () => {
    const all = [
      result({ title: 'Dune', creator: 'Frank Herbert', year: 1965 }),
      result({ title: 'Dune Messiah', creator: 'Frank Herbert', year: 1969 }),
      result({ title: 'Dune: Part One', mediaType: 'movie', creator: 'Denis Villeneuve', year: 2021 }),
      result({ title: 'Dune: Part Two', mediaType: 'movie', creator: 'Denis Villeneuve', year: 2024 }),
      result({ title: 'The Alchemist', creator: 'Paulo Coelho', year: 1988 }),
      result({ title: 'The Alchemist: 25th Anniversary Edition', creator: 'Paulo Coelho', year: 1988 }),
      result({ title: 'The Alchemist', creator: 'Paulo Coelho', year: 2006 }),
    ];
    const groups = groupSearchResults(all);
    const memberIds = groups.flatMap((group) => group.members.map((m) => m.externalId));
    expect(new Set(memberIds).size).toBe(all.length);
    expect(memberIds).toHaveLength(all.length);
  });
});
