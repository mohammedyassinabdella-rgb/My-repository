import { Fragment, useEffect, useMemo, useState } from 'react';
import { Layers } from 'lucide-react';
import { ResultCard } from './SearchResultCard';
import { groupSearchResults } from '../lib/search-curation';
import type { SearchResult } from '../types';

const PAGE = 24;

/**
 * Curated search results grid.
 *
 * Sequels, parts, seasons and distinct works always stay as their own cards.
 * Editions/remakes of the same work are kept too, but grouped under their top
 * result behind an expandable "N نسخة/إصدار تاني" toggle so the list stays tidy
 * without ever dropping a legitimate entry.
 */
export function SearchResultsGrid({ results, query }: { results: SearchResult[]; query: string }) {
  const groups = useMemo(() => groupSearchResults(results), [results]);
  const variantCount = useMemo(
    () => groups.reduce((sum, group) => sum + group.variants.length, 0),
    [groups],
  );
  const [visible, setVisible] = useState(PAGE);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  // Reset paging + expansion whenever a new result set arrives.
  useEffect(() => {
    setVisible(PAGE);
    setExpanded(new Set());
  }, [results, query]);

  const visibleGroups = groups.slice(0, visible);
  const shownCount = visibleGroups.reduce(
    (sum, group) => sum + 1 + (expanded.has(group.key) ? group.variants.length : 0),
    0,
  );
  const allExpanded =
    variantCount > 0 && groups.every((group) => group.variants.length === 0 || expanded.has(group.key));

  const toggleGroup = (key: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleAll = () => {
    if (allExpanded) setExpanded(new Set());
    else setExpanded(new Set(groups.filter((group) => group.variants.length > 0).map((group) => group.key)));
  };

  let cardIndex = 0;

  return (
    <div className="results-curated">
      {variantCount > 0 ? (
        <div className="results-curation-bar">
          <span className="results-curation-info">
            <Layers size={14} />
            <span>
              <strong className="num">{variantCount}</strong> نسخة/إصدار إضافي لنفس العمل — متجمّعة تحت
              النتيجة الأصلية، والأجزاء والمواسم والتكملات لسه كل واحد لوحده.
            </span>
          </span>
          <button type="button" className="chip chip-mini" onClick={toggleAll} aria-pressed={allExpanded}>
            {allExpanded ? 'اخفي النسخ الإضافية' : 'اعرض كل النسخ الإضافية'}
          </button>
        </div>
      ) : null}

      <div className="results-grid">
        {visibleGroups.map((group) => {
          const isOpen = expanded.has(group.key);
          return (
            <Fragment key={group.key}>
              <ResultCard
                result={group.primary}
                index={cardIndex++}
                variants={
                  group.variants.length > 0
                    ? {
                        count: group.variants.length,
                        expanded: isOpen,
                        onToggle: () => toggleGroup(group.key),
                      }
                    : undefined
                }
              />
              {isOpen
                ? group.variants.map((variant) => (
                    <ResultCard
                      key={`${group.key}:${variant.externalId}`}
                      result={variant}
                      index={cardIndex++}
                      editionBadge={variant.mediaType === 'book' ? 'إصدار تاني' : 'نسخة تانية'}
                    />
                  ))
                : null}
            </Fragment>
          );
        })}
      </div>

      <div className="results-more">
        <span className="results-count" aria-live="polite">
          ظاهر <strong className="num">{shownCount}</strong> من إجمالي{' '}
          <strong className="num">{results.length}</strong> نتيجة
          {groups.length < results.length ? (
            <>
              {' '}
              · <strong className="num">{groups.length}</strong> عمل أساسي
            </>
          ) : null}
        </span>
        {visible < groups.length ? (
          <button type="button" className="btn btn-ghost" onClick={() => setVisible((count) => count + PAGE)}>
            اعرض {Math.min(PAGE, groups.length - visible)} نتيجة أخرى · باقي {groups.length - visible}
          </button>
        ) : null}
      </div>
    </div>
  );
}
