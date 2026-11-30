// GSAP set-up (DEC-017). Choreographed timelines only: they replay cues and never change data.
// All plugins ship in the npm package since 3.13 (Standard "no charge" license, not OSI).
import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { Flip } from 'gsap/Flip';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(useGSAP, CustomEase, DrawSVGPlugin, Flip, MotionPathPlugin, SplitText);
// Timelines follow wall-clock time even when a frame is slow (weak GPUs, software GL): set pieces end when
// they should instead of drifting late, which keeps cue timing honest.
gsap.ticker.lagSmoothing(0);

// Review captures (scripts/review.mjs, URL flag `?review`) may freeze timelines to grab a still frame. Inert otherwise.
if (typeof window !== 'undefined' && /[?&]review(&|$)/.test(window.location.search)) {
  (window as unknown as { __hsGsap?: typeof gsap }).__hsGsap = gsap;
}

// House eases: a candle that catches (overshoot then settles) and a heavy fall into earth.
CustomEase.create('catch', 'M0,0 C0.14,0 0.24,1.18 0.42,1.08 0.56,1 0.62,0.97 0.74,1 0.86,1.02 1,1 1,1');
CustomEase.create('thud', 'M0,0 C0.5,0 0.72,0.62 0.82,1 0.86,0.96 0.9,0.94 0.94,0.97 0.97,1 1,1 1,1');

export { CustomEase, DrawSVGPlugin, Flip, gsap, MotionPathPlugin, SplitText, useGSAP };
