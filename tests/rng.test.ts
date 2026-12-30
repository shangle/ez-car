import { describe, expect, it } from 'vitest';
import { SeededRng } from '../src/core/rng';

describe('SeededRng', () => {
  it('produces identical sequences for the same seed', () => {
    const a = new SeededRng(4201);
    const b = new SeededRng(4201);
    for (let i = 0; i < 50; i++) {
      expect(a.next()).toBe(b.next());
    }
  });

  it('diverges for different seeds', () => {
    const a = new SeededRng(1);
    const b = new SeededRng(2);
    expect(a.next()).not.toBe(b.next());
  });

  it('respects range, int, chance, and pick bounds', () => {
    const rng = new SeededRng(999);
    const choices = ['a', 'b', 'c'] as const;
    for (let i = 0; i < 100; i++) {
      const r = rng.range(10, 20);
      expect(r).toBeGreaterThanOrEqual(10);
      expect(r).toBeLessThan(20);

      const n = rng.int(-3, 5);
      expect(n).toBeGreaterThanOrEqual(-3);
      expect(n).toBeLessThanOrEqual(5);
      expect(Number.isInteger(n)).toBe(true);

      expect(choices).toContain(rng.pick(choices));
    }
    expect(rng.chance(0)).toBe(false);
    expect(rng.chance(1)).toBe(true);
  });

  it('isolates forked child streams deterministically', () => {
    const parent1 = new SeededRng(777);
    const parent2 = new SeededRng(777);
    const c1a = parent1.fork(101);
    const c1b = parent1.fork(202);
    const c2a = parent2.fork(101);
    const c2b = parent2.fork(202);
    expect(c1a.next()).toBe(c2a.next());
    expect(c1b.next()).toBe(c2b.next());
    expect(c1a.next()).not.toBe(c1b.next());
  });
});
