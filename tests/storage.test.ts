import { describe, it, expect } from 'vitest';
import type { ActivityEntry, LibraryItem, LibraryState } from '../src/types';
import {
  GUEST_OWNER,
  LEGACY_MIGRATED_KEY,
  LEGACY_RECENT_KEY,
  LEGACY_STORAGE_KEY,
  clearGuestDraft,
  clearOwnerState,
  createFreshState,
  getInitialState,
  libraryStorageKey,
  loadRecentSearches,
  loadRecentSearchesByOwnerKey,
  loadState,
  mergeGuestIntoAccount,
  ownerKey,
  parseImportedState,
  quickSearchRecentKey,
  sanitizeState,
  saveRecentSearches,
  saveRecentSearchesByOwnerKey,
  saveState,
  userOwner,
} from '../src/lib/storage';

function item(overrides: Partial<LibraryItem> = {}): LibraryItem {
  return {
    id: 'item-1',
    mediaType: 'book',
    title: 'Dune',
    creator: 'Frank Herbert',
    year: 1965,
    cover: '',
    genre: 'خيال علمي',
    progress: 0,
    status: 'want',
    rating: 0,
    favorite: false,
    source: 'manual',
    addedAt: 1000,
    ...overrides,
  };
}

function stateWith(items: LibraryItem[], activity: LibraryState['activity'] = []): LibraryState {
  return { ...createFreshState('محمد'), items, activity };
}

function activity(overrides: Partial<ActivityEntry> = {}): ActivityEntry {
  return {
    id: 'act-1',
    itemId: 'item-1',
    kind: 'added',
    title: 'Dune',
    cover: '',
    mediaType: 'book',
    at: 1000,
    ...overrides,
  };
}

describe('storage scoping & isolation', () => {
  it('namespaces every owner (guest draft vs each account)', () => {
    const a = userOwner('u-aaa');
    const b = userOwner('u-bbb');

    expect(ownerKey(GUEST_OWNER)).toBe('guest');
    expect(ownerKey(a)).toBe('user:u-aaa');
    expect(ownerKey(userOwner('a/b c'))).toBe('user:a%2Fb%20c');
    expect(libraryStorageKey(GUEST_OWNER)).toBe('hekaya:guest:library:v1');
    expect(libraryStorageKey(a)).toBe('hekaya:user:u-aaa:library:v1');
    expect(quickSearchRecentKey(b)).toBe('hekaya:user:u-bbb:quicksearch:recent:v1');
    expect(new Set([libraryStorageKey(GUEST_OWNER), libraryStorageKey(a), libraryStorageKey(b)]).size).toBe(3);
  });

  it('keeps library, progress, activity and streak inputs isolated per user and guest', () => {
    const alice = userOwner('u-alice');
    const bob = userOwner('u-bob');

    const aliceState: LibraryState = {
      ...stateWith(
        [item({ id: 'a-1', title: 'Dune', status: 'done', progress: 100, rating: 5 })],
        [activity({ id: 'a-act', itemId: 'a-1', kind: 'done', at: 5000 })],
      ),
      profile: { name: 'أليس' },
      monthlyGoal: 12,
      theme: 'light',
    };
    const guestState = stateWith([item({ id: 'g-1', title: 'Dune Messiah', creator: 'Frank Herbert' })]);

    saveState(alice, aliceState);
    saveState(GUEST_OWNER, guestState);

    // Bob has never stored anything → fresh empty library, never Alice's or the guest's.
    expect(loadState(bob)).toBeNull();
    expect(getInitialState(bob).items).toEqual([]);
    expect(getInitialState(bob).profile.name).toBe('مكتبتي');

    const loadedAlice = loadState(alice)!;
    expect(loadedAlice.items.map((i) => i.id)).toEqual(['a-1']);
    expect(loadedAlice.items[0].progress).toBe(100);
    expect(loadedAlice.activity.map((a) => a.id)).toEqual(['a-act']);
    expect(loadedAlice.profile.name).toBe('أليس');
    expect(loadedAlice.monthlyGoal).toBe(12);
    expect(loadedAlice.theme).toBe('light');

    const loadedGuest = loadState(GUEST_OWNER)!;
    expect(loadedGuest.items.map((i) => i.id)).toEqual(['g-1']);
    expect(loadedGuest.profile.name).toBe('محمد');

    // Clearing one owner leaves the others untouched.
    clearOwnerState(alice);
    expect(loadState(alice)).toBeNull();
    expect(loadState(GUEST_OWNER)?.items.map((i) => i.id)).toEqual(['g-1']);
    expect(loadState(bob)).toBeNull();
  });

  it('stores separate progress/streak activity per account', () => {
    const alice = userOwner('u-alice');
    const bob = userOwner('u-bob');
    const aliceState = stateWith(
      [item({ id: 'a-1' })],
      [activity({ id: 'a-1', itemId: 'a-1', kind: 'done', at: Date.now() })],
    );
    const bobState = stateWith([item({ id: 'b-1', title: 'Dune Messiah' })]);
    saveState(alice, aliceState);
    saveState(bob, bobState);

    expect(loadState(alice)!.activity).toHaveLength(1);
    expect(loadState(bob)!.activity).toHaveLength(0);
    expect(loadState(bob)!.items[0].id).toBe('b-1');
  });

  it('migrates the legacy global library once into the guest draft', () => {
    const legacy = stateWith([item({ id: 'legacy-1', title: 'Dune', source: 'seed' })], [activity({ itemId: 'legacy-1' })]);
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(legacy));

    // Accounts never inherit the legacy guest data.
    expect(loadState(userOwner('u-alice'))).toBeNull();
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).not.toBeNull();

    const guest = loadState(GUEST_OWNER)!;
    expect(guest.items.map((i) => i.id)).toEqual(['legacy-1']);
    expect(guest.items[0].source).toBe('seed');
    expect(localStorage.getItem(LEGACY_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(LEGACY_MIGRATED_KEY)).toBe('1');
    expect(loadState(GUEST_OWNER)!.items).toHaveLength(1);

    // Clearing the guest draft must not let the legacy key resurrect it.
    clearGuestDraft();
    expect(loadState(GUEST_OWNER)).toBeNull();
  });

  it('preserves seed/catalog items and sanitizes untrusted persisted or imported state', () => {
    const raw = {
      version: 1,
      items: [
        item({ id: 'seed-1', source: 'seed' }),
        {
          ...item({ id: 'manual-1', title: '  Manual  ', mediaType: 'movie', status: 'done', progress: 10 }),
          source: 'made-up',
        },
        item({ id: 'seed-1', title: 'Duplicate id' }),
        { id: 'bad', title: 'No media type' },
        { id: 'bad-2', mediaType: 'book' },
      ],
      activity: [
        activity({ id: 'ok', itemId: 'manual-1', at: 2000 }),
        activity({ id: 'old', itemId: 'seed-1', at: 1500 }),
        activity({ id: 'ghost', itemId: 'missing-item', at: 3000 }),
        { id: 'broken' },
      ],
      profile: { name: '  ' },
      monthlyGoal: 999,
      theme: 'light',
      createdAt: 123,
    };

    const sanitized = sanitizeState(raw)!;
    expect(sanitized.items.map((i) => i.id)).toEqual(['seed-1', 'manual-1']);
    expect(sanitized.items[0].source).toBe('seed');
    expect(sanitized.items[1].title).toBe('Manual');
    expect(sanitized.items[1].source).toBe('manual');
    expect(sanitized.items[1].progress).toBe(100);
    expect(sanitized.activity.map((a) => a.id)).toEqual(['ok', 'old']);
    expect(sanitized.profile.name).toBe('مكتبتي');
    expect(sanitized.monthlyGoal).toBe(200);
    expect(sanitized.theme).toBe('light');

    expect(sanitizeState(null)).toBeNull();
    expect(sanitizeState({ items: [], activity: 'nope' })).toBeNull();
  });

  it('round-trips export/import and rejects malformed or oversized imports', () => {
    const original = stateWith([item({ id: 'x-1', source: 'cache', notes: 'ملاحظة' })], [activity({ itemId: 'x-1' })]);
    const imported = parseImportedState(JSON.stringify(original))!;
    expect(imported.items[0].id).toBe('x-1');
    expect(imported.items[0].source).toBe('cache');
    expect(imported.items[0].notes).toBe('ملاحظة');
    expect(imported.activity).toHaveLength(1);

    expect(parseImportedState('not json')).toBeNull();
    expect(parseImportedState('[]')).toBeNull();
    expect(parseImportedState('')).toBeNull();
    expect(parseImportedState('x'.repeat(5_000_001))).toBeNull();
  });
});

describe('guest draft → account merge', () => {
  it('adds only non-conflicting guest items and never overwrites account data', () => {
    const account: LibraryState = {
      ...stateWith(
        [
          item({
            id: 'acct-dune',
            title: 'Dune',
            creator: 'Frank Herbert',
            status: 'done',
            progress: 100,
            rating: 5,
            notes: 'ملاحظات الحساب',
          }),
        ],
        [activity({ id: 'acct-act', itemId: 'acct-dune', kind: 'done', at: 1000 })],
      ),
      profile: { name: 'محمد' },
      monthlyGoal: 10,
      theme: 'light',
    };
    const guest: LibraryState = {
      ...stateWith(
        [
          // Same work as an account item (different id + status) → must be skipped, not overwrite.
          item({ id: 'guest-dune', title: 'Dune', creator: 'Frank Herbert', status: 'want', progress: 0 }),
          item({ id: 'guest-sequel', title: 'Dune Messiah', creator: 'Frank Herbert', year: 1969 }),
        ],
        [
          activity({ id: 'guest-act-1', itemId: 'guest-dune', kind: 'added', at: 2000 }),
          activity({ id: 'guest-act-2', itemId: 'guest-sequel', kind: 'added', title: 'Dune Messiah', at: 3000 }),
        ],
      ),
      profile: { name: 'ضيف' },
      theme: 'dark',
    };

    const result = mergeGuestIntoAccount(account, guest);

    expect(result.addedItems).toBe(1);
    expect(result.skippedItems).toBe(1);
    expect(result.addedActivity).toBe(1);

    // Account entry is untouched.
    const dune = result.state.items.find((i) => i.title === 'Dune')!;
    expect(dune.id).toBe('acct-dune');
    expect(dune.status).toBe('done');
    expect(dune.progress).toBe(100);
    expect(dune.rating).toBe(5);
    expect(dune.notes).toBe('ملاحظات الحساب');
    // Guest non-conflicting item was appended.
    expect(result.state.items.map((i) => i.id)).toEqual(['acct-dune', 'guest-sequel']);
    // Only activity belonging to the newly added item is carried over.
    expect(result.state.activity.map((a) => a.id).sort()).toEqual(['acct-act', 'guest-act-2']);
    // Account-level settings win.
    expect(result.state.profile.name).toBe('محمد');
    expect(result.state.theme).toBe('light');
    expect(result.state.monthlyGoal).toBe(10);

    // Inputs are not mutated.
    expect(account.items).toHaveLength(1);
    expect(guest.items).toHaveLength(2);
  });

  it('treats a same-id guest item as a conflict even when the title differs', () => {
    const account = stateWith([item({ id: 'same', title: 'Dune', notes: 'account' })]);
    const guest = stateWith([item({ id: 'same', title: 'Dune Messiah', notes: 'guest' })]);
    const result = mergeGuestIntoAccount(account, guest);
    expect(result.addedItems).toBe(0);
    expect(result.skippedItems).toBe(1);
    expect(result.state.items).toHaveLength(1);
    expect(result.state.items[0].title).toBe('Dune');
    expect(result.state.items[0].notes).toBe('account');
  });

  it('copies everything into a fresh empty account', () => {
    const account = createFreshState('سارة');
    const guest = stateWith([item({ id: 'g-1' }), item({ id: 'g-2', title: 'Dune Messiah' })]);
    const result = mergeGuestIntoAccount(account, guest);
    expect(result.addedItems).toBe(2);
    expect(result.state.items).toHaveLength(2);
  });
});

describe('owner-scoped quick-search recents', () => {
  it('scopes recents per owner and dedupes with Arabic normalization', () => {
    const alice = userOwner('u-alice');
    const bob = userOwner('u-bob');

    saveRecentSearches(alice, ['أحمد', 'احمد', 'Dune', 'dune', 'x']);
    expect(loadRecentSearches(alice)).toEqual(['أحمد', 'Dune']);
    expect(loadRecentSearches(bob)).toEqual([]);
    expect(loadRecentSearches(GUEST_OWNER)).toEqual([]);

    saveRecentSearchesByOwnerKey('guest', ['الخيميائي']);
    expect(loadRecentSearchesByOwnerKey('guest')).toEqual(['الخيميائي']);
    expect(loadRecentSearches(userOwner('u-bob'))).toEqual([]);

    saveRecentSearches(alice, []);
    expect(loadRecentSearches(alice)).toEqual([]);
    expect(loadRecentSearchesByOwnerKey('guest')).toEqual(['الخيميائي']);
  });

  it('migrates the legacy global recents once into the guest draft', () => {
    localStorage.setItem(LEGACY_RECENT_KEY, JSON.stringify(['Dune', 'Dune', 'إنترستيلر', 42]));

    // Accounts do not see the legacy list.
    expect(loadRecentSearches(userOwner('u-alice'))).toEqual([]);
    expect(localStorage.getItem(LEGACY_RECENT_KEY)).not.toBeNull();

    expect(loadRecentSearches(GUEST_OWNER)).toEqual(['Dune', 'إنترستيلر']);
    expect(localStorage.getItem(LEGACY_RECENT_KEY)).toBeNull();
    expect(localStorage.getItem(quickSearchRecentKey(GUEST_OWNER))).toBe(JSON.stringify(['Dune', 'إنترستيلر']));

    // Once migrated, clearing the guest list does not resurrect the legacy key.
    saveRecentSearches(GUEST_OWNER, []);
    expect(loadRecentSearches(GUEST_OWNER)).toEqual([]);
  });
});
