import { describe, expect, it } from 'vitest';
import { createQualityJudge } from './resolution';

function afterFrames(...gaps: number[]) {
  const judge = createQualityJudge();
  for (const gap of gaps) judge.addFrame(gap);
  return judge;
}
const repeat = (gap: number, times: number) => Array<number>(times).fill(gap);

describe('createQualityJudge', () => {
  it('stays at full quality on a fast device', () => {
    expect(afterFrames(...repeat(16.7, 100)).getQuality()).toBe(1);
  });

  it('lowers the quality while frames are slow, but only so far', () => {
    expect(afterFrames(...repeat(60, 4)).getQuality()).toBeCloseTo(0.7);
    expect(afterFrames(...repeat(200, 200)).getQuality()).toBe(0.3);
  });

  it('forgives a single hiccup', () => {
    expect(afterFrames(16, 16, 60, 16).getQuality()).toBe(1);
  });

  it('ignores the time when nothing was moving', () => {
    expect(afterFrames(...repeat(5_000, 50)).getQuality()).toBe(1);
  });

  it('recovers on an ordinary 60 Hz screen', () => {
    const judge = afterFrames(...repeat(60, 4), ...repeat(16.7, 100));
    expect(judge.getQuality()).toBe(1);
  });

  it('recovers slowly when the device speeds up', () => {
    const judge = afterFrames(...repeat(60, 4));
    for (const gap of repeat(8, 4)) judge.addFrame(gap);
    expect(judge.getQuality()).toBeCloseTo(0.77);
    for (const gap of repeat(8, 100)) judge.addFrame(gap);
    expect(judge.getQuality()).toBe(1);
  });
});
