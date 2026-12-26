/** Gives the same "random" numbers for the same seed, so test runs match. */
export function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed * 16_807) % 2_147_483_647;
    return seed / 2_147_483_647;
  };
}
