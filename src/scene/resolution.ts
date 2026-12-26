/** Slower than this, in milliseconds per frame, looks like stuttering. */
const SLOW_FRAME_MS = 28;
/**
 * Fast enough to try a sharper picture again. A 60 Hz screen never shows frames
 * faster than every 16.7 milliseconds, so this has to be more than that.
 */
const FAST_FRAME_MS = 18;
/** A longer gap means that nothing was moving, so it says nothing about speed. */
const IDLE_MS = 400;
/** Judging by one frame would react to every hiccup. */
const FRAMES_TO_JUDGE = 4;
const LOWEST_QUALITY = 0.3;

/**
 * Finds the highest resolution at which this device still moves smoothly. The
 * quality is a share of the full resolution, from 0.3 to 1.
 */
export function createQualityJudge() {
  let quality = 1;
  let gaps: number[] = [];

  return {
    getQuality: () => quality,

    /** Call this for each frame, with the time since the one before. */
    addFrame(gap: number) {
      if (gap > IDLE_MS) {
        gaps = [];
        return;
      }
      gaps.push(gap);
      if (gaps.length < FRAMES_TO_JUDGE) return;

      const average = gaps.reduce((sum, value) => sum + value, 0) / gaps.length;
      gaps = [];
      if (average > SLOW_FRAME_MS) quality = Math.max(quality * 0.7, LOWEST_QUALITY);
      // Goes up in smaller steps than down, so it settles instead of swinging.
      else if (average < FAST_FRAME_MS) quality = Math.min(quality * 1.1, 1);
    },
  };
}
