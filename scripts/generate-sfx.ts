/**
 * npm run sfx:generate
 * Synthesizes the short sound effects the Player plays (Requirement 39.2): the envelope opening, the card
 * flying in, the burn and the card jumpscare, plus the Ritual sounds (Requirement 41.16): the gift paper
 * tearing, a knock on the door, the door creaking open, the party popper, the reward chime and the popper
 * fizzling. Everything is generated from noise and sine waves, so the files are original. Each file is
 * limited, normalized and measured against the Peak_Cap and the Short_Term_Limit, and the script exits
 * nonzero if one breaks a limit. Each Ritual sound is trimmed to under 3 s; the printed duration is read
 * back from the written file.
 */
import fs from "node:fs";
import path from "node:path";
import { AUDIO } from "../lib/config";
import { ffmpeg, ffprobe } from "../lib/media/ffmpeg";
import { measureLoudness } from "../lib/media/measure";

const OUT = path.join(process.cwd(), "public", "sfx");

interface Sfx {
  name: string;
  /** Output length; the file is trimmed to it. Ritual sounds stay under 3 s (Requirement 41.16). */
  seconds: number;
  /** An ffmpeg filtergraph that ends in [out]. */
  graph: string;
  /** Integrated loudness target before limiting. */
  lufs: number;
}

/**
 * Ends a Ritual graph. Sounds shorter than 1 s are padded with silence to 1 s, so loudnorm measures them
 * over full 400 ms blocks instead of guessing (the output is trimmed back to `seconds`). The mono source
 * is copied to two equal channels before loudnorm, so the later `-ac 2` upmix does not take 3 dB off the
 * peak headroom of a percussive sound.
 */
const RITUAL_TAIL = "apad=whole_dur=1,pan=stereo|c0=c0|c1=c0[out]";

/** One soft bell note starting at t0: the fundamental, a slightly detuned twin, an octave and a faint inharmonic partial. */
function bell(freq: number, t0: number, amp: number): string {
  const u = `(t-${t0})`;
  const twin = (freq * 1.004).toFixed(2);
  const octave = (freq * 2).toFixed(2);
  const partial = (freq * 2.76).toFixed(1);
  return (
    `${amp}*gte(t,${t0})*(1-exp(-400*${u}))*exp(-3.4*${u})*(sin(2*PI*${freq}*${u})+0.5*sin(2*PI*${twin}*${u})` +
    `+0.3*sin(2*PI*${octave}*${u})*exp(-3*${u})+0.1*sin(2*PI*${partial}*${u})*exp(-8*${u}))`
  );
}

const SFX: Sfx[] = [
  {
    // A wax seal cracking, then stiff paper unfolding.
    name: "open",
    seconds: 1.1,
    lufs: -24,
    graph: [
      "anoisesrc=d=0.08:c=white:a=0.9:seed=3,highpass=f=2500,afade=t=out:st=0.01:d=0.07[crack]",
      "anoisesrc=d=1.1:c=pink:a=0.5:seed=7,bandpass=f=2200:w=2600,volume='0.25+0.75*abs(sin(2*PI*5.5*t))*exp(-1.6*t)':eval=frame,afade=t=in:d=0.12,afade=t=out:st=0.7:d=0.4[rustle]",
      "[crack]apad=whole_dur=1.1[c2]",
      "[c2][rustle]amix=inputs=2:normalize=0[out]",
    ].join(";"),
  },
  {
    // The card sweeping toward the screen.
    name: "whoosh",
    seconds: 0.9,
    lufs: -25,
    graph: "anoisesrc=d=0.9:c=pink:a=0.7:seed=11,lowpass=f=1400,highpass=f=180,volume='pow(sin(PI*t/0.9),3)':eval=frame[out]",
  },
  {
    // Paper catching fire: a low roar with dry crackles.
    name: "burn",
    seconds: 3.4,
    lufs: -22,
    graph: [
      "anoisesrc=d=3.4:c=brown:a=0.8:seed=5,lowpass=f=700,afade=t=in:d=0.6,afade=t=out:st=2.6:d=0.8[roar]",
      "aevalsrc='(gt(random(0),0.993))*(0.4+0.6*random(1))*(2*random(2)-1)':d=3.4:s=48000,highpass=f=1200,lowpass=f=7000,afade=t=in:d=0.3,afade=t=out:st=2.8:d=0.6[crack]",
      "[roar][crack]amix=inputs=2:normalize=0[out]",
    ].join(";"),
  },
  {
    // The jumpscare: a sub boom under a beating, bending screech. One hit, no repeats.
    name: "sting",
    seconds: 1.5,
    lufs: -18,
    graph:
      "aevalsrc='0.7*sin(2*PI*(52-18*t)*t)*exp(-2.6*t)+0.22*(sin(2*PI*(760+90*t)*t)+sin(2*PI*(803+70*t)*t+2.5*sin(2*PI*7*t)))*exp(-1.9*t)*(1-exp(-40*t))':d=1.5:s=48000,afade=t=out:st=1.1:d=0.4[out]",
  },

  // Ritual sounds (Requirement 41). In the aevalsrc expressions, random(n) is a per-sample noise source
  // that keeps its seed in variable n, and st(n)/ld(n) keep state between samples, so each expression
  // uses a different index for every random() and st().
  {
    // Christmas: wrapping paper ripping in two pulls. Grainy band-passed noise whose level jumps every few
    // milliseconds (faster as the rip speeds up), with sparse fiber cracks on top.
    name: "tear",
    seconds: 0.6,
    lufs: -24,
    graph: [
      "aevalsrc='if(lt(random(4),0.004+0.03*t),st(6,pow(random(5),2)),0);(0.8*(2*random(3)-1)*(0.12+0.88*ld(6))+1.2*gt(random(0),0.992)*(2*random(1)-1)*(0.5+0.5*random(2)))*(min(1,t/0.02)*if(lt(t,0.3),1,exp(-(t-0.3)*40))+0.75*gte(t,0.34)*min(1,(t-0.34)/0.015)*if(lt(t,0.5),1,exp(-(t-0.5)*30)))':d=0.6:s=48000",
      "highpass=f=900,lowpass=f=8000,equalizer=f=3500:t=q:w=1.2:g=4",
      RITUAL_TAIL,
    ].join(","),
  },
  {
    // Halloween: one knuckle on a wooden door, played once per knock. A noise click, a short falling thump
    // and damped wooden modes at 260, 560 and 1150 Hz, so the knock still reads on a phone speaker.
    name: "knock",
    seconds: 0.35,
    lufs: -22,
    graph: [
      "aevalsrc='(0.45*sin(2*PI*(160*t+1.4*(1-exp(-50*t))))*exp(-30*t)+0.6*sin(2*PI*260*t)*exp(-32*t)+0.5*sin(2*PI*560*t)*exp(-50*t)+0.25*sin(2*PI*1150*t)*exp(-85*t))*(1-exp(-1500*t))+0.5*(2*random(0)-1)*exp(-1200*t)':d=0.35:s=48000",
      "lowpass=f=5000,afade=t=out:st=0.27:d=0.08",
      RITUAL_TAIL,
    ].join(","),
  },
  {
    // Halloween Dread fake-out: the door creaks open on an empty hallway. A stick-slip pulse train whose
    // rate rises and falls (about 40 to 95 Hz) with a slow wobble, rung through wooden resonances. Quiet.
    name: "creak",
    seconds: 1.3,
    lufs: -27,
    graph: [
      // st(1) is the integrated pulse phase of 40 + 55*sin(PI*t/1.3) + 10*sin(2*PI*1.7*t) + 5*sin(2*PI*4.1*t) Hz.
      "aevalsrc='st(1,40*t-22.759*cos(PI*t/1.3)-0.93621*cos(2*PI*1.7*t)-0.19409*cos(2*PI*4.1*t));(0.7+0.3*sin(2*PI*3.1*t))*exp(-14*(ld(1)-floor(ld(1))))':d=1.3:s=48000",
      "highpass=f=280,lowpass=f=3400,equalizer=f=820:t=q:w=5:g=14,equalizer=f=1650:t=q:w=6:g=9,equalizer=f=2450:t=q:w=7:g=5",
      "afade=t=in:d=0.18,afade=t=out:st=0.95:d=0.35",
      RITUAL_TAIL,
    ].join(","),
  },
  {
    // Congrats Wish: a party popper. A sharp band-passed crack with a little confetti hiss over a short
    // falling thump.
    name: "pop",
    seconds: 0.4,
    lufs: -21,
    graph: [
      "aevalsrc='(2*random(0)-1)*exp(-55*t)*(1-exp(-3000*t))+0.14*(2*random(1)-1)*gte(t,0.03)*exp(-7*t)':d=0.4:s=48000,highpass=f=400,lowpass=f=7000,equalizer=f=1200:t=q:w=1:g=4[crack]",
      "aevalsrc='(0.45*sin(2*PI*(140*t+1.6*(1-exp(-50*t))))+0.3*sin(2*PI*(280*t+3.2*(1-exp(-50*t)))))*exp(-25*t)*(1-exp(-2000*t))':d=0.4:s=48000[thump]",
      `[crack][thump]amix=inputs=2:normalize=0,afade=t=out:st=0.3:d=0.1,${RITUAL_TAIL}`,
    ].join(";"),
  },
  {
    // Wish reward: a warm, happy chime. A rising C major arpeggio (C5, E5, G5) of soft bells in a short room.
    name: "chime",
    seconds: 1.4,
    lufs: -23,
    graph: [
      `aevalsrc='${bell(523.25, 0, 0.5)}+${bell(659.25, 0.11, 0.45)}+${bell(783.99, 0.22, 0.45)}':d=1.4:s=48000`,
      "aecho=0.8:0.75:55|97:0.22|0.13",
      "lowpass=f=6000,afade=t=out:st=1.05:d=0.35",
      RITUAL_TAIL,
    ].join(","),
  },
  {
    // Congrats Dread fake-out: the popper fizzles, a sad "pfft". A soft puff, then hissing air through a
    // two-pole low-pass whose cutoff falls from about 3.8 kHz to 250 Hz (st(5) is the coefficient,
    // st(1) and st(2) the filter state), over a faint sinking tone.
    name: "fizzle",
    seconds: 0.7,
    lufs: -25,
    graph: [
      "aevalsrc='st(5,1-exp(-2*PI*(250+3600*exp(-4.5*t))/48000));st(1,ld(1)+ld(5)*((2*random(0)-1)-ld(1)));st(2,ld(2)+ld(5)*(ld(1)-ld(2)));3*ld(2)*(1-exp(-120*t))*exp(-2.6*t)+0.5*sin(2*PI*150*t)*exp(-60*t)+0.08*sin(2*PI*(520*t-90*t*t))*exp(-3*t)':d=0.7:s=48000",
      "highpass=f=70,afade=t=out:st=0.5:d=0.2",
      RITUAL_TAIL,
    ].join(","),
  },

  // Spirit board and Hand_Scare sounds (spirit board sprint). Loops ("whisper", "heartbeat") use only
  // modulation frequencies that repeat exactly over the file length, so the seam is inaudible.
  {
    // Breathy whispers that circle the listener: formant-shaped noise in syllable bursts (rates are
    // multiples of 1/3 Hz, so the envelope repeats every 3 s) with a few sibilant hisses.
    name: "whisper",
    seconds: 3,
    lufs: -21,
    graph: [
      "anoisesrc=d=3:c=pink:a=0.8:seed=21,highpass=f=700,lowpass=f=7500,equalizer=f=1100:t=q:w=3:g=8,equalizer=f=2600:t=q:w=4:g=6,volume='(0.08+0.92*pow(abs(sin(2*PI*(7/3)*t+1.3*sin(2*PI*(2/3)*t))),4))*(0.55+0.45*sin(2*PI*(1/3)*t))':eval=frame[breath]",
      "anoisesrc=d=3:c=white:a=0.6:seed=23,highpass=f=4500,volume='pow(abs(sin(2*PI*(4/3)*t+0.6)),24)':eval=frame[hiss]",
      "[breath][hiss]amix=inputs=2:normalize=0,pan=stereo|c0=c0|c1=c0[out]",
    ].join(";"),
  },
  {
    // A heart in the dark: lub-dub, low and close, decayed to silence before the 1 s loop point.
    name: "heartbeat",
    seconds: 1,
    lufs: -20,
    graph: [
      "aevalsrc='0.9*sin(2*PI*(58-20*(t-0.03))*(t-0.03))*gte(t,0.03)*exp(-22*(t-0.03))*(1-exp(-400*(t-0.03)))+0.7*sin(2*PI*(66-24*(t-0.29))*(t-0.29))*gte(t,0.29)*exp(-26*(t-0.29))*(1-exp(-400*(t-0.29)))':d=1:s=48000",
      "lowpass=f=180,afade=t=out:st=0.8:d=0.2",
      RITUAL_TAIL,
    ].join(","),
  },
  {
    // The planchette dragged across the board: wood grinding on wood with stick-slip judder.
    name: "scrape",
    seconds: 0.5,
    lufs: -21,
    graph: [
      "anoisesrc=d=0.5:c=brown:a=0.9:seed=31,highpass=f=150,lowpass=f=2400,equalizer=f=420:t=q:w=3:g=10,equalizer=f=1150:t=q:w=4:g=6",
      "volume='(0.35+0.65*pow(abs(sin(2*PI*(38+30*t)*t)),2))*min(1,t/0.04)*if(lt(t,0.38),1,exp(-(t-0.38)*30))':eval=frame",
      RITUAL_TAIL,
    ].join(","),
  },
  {
    // A candle snuffed: a short breath puff, then a thin falling hiss as the wick smokes.
    name: "candleout",
    seconds: 0.6,
    lufs: -23,
    graph: [
      "anoisesrc=d=0.6:c=pink:a=0.9:seed=41,lowpass=f=900,volume='(1-exp(-300*t))*exp(-18*t)':eval=frame[puff]",
      "anoisesrc=d=0.6:c=white:a=0.5:seed=43,highpass=f=3000,lowpass=f=9000,volume='gte(t,0.05)*(1-exp(-60*(t-0.05)))*exp(-5.5*t)':eval=frame[hiss]",
      `[puff][hiss]amix=inputs=2:normalize=0,afade=t=out:st=0.45:d=0.15,${RITUAL_TAIL}`,
    ].join(";"),
  },
  {
    // The hand skittering toward the camera: fast, irregular, wet fingertip taps with a little squelch.
    name: "crawl",
    seconds: 1,
    lufs: -15,
    graph: [
      `aevalsrc='${crawlTaps()}':d=1:s=48000`,
      "highpass=f=90,lowpass=f=7000,equalizer=f=900:t=q:w=2:g=5,afade=t=out:st=0.9:d=0.1",
      RITUAL_TAIL,
    ].join(","),
  },
  {
    // The palm slamming the glass: a body thump, a sharp crack and falling shards that tinkle out.
    name: "slam",
    seconds: 0.8,
    lufs: -11,
    graph: [
      "aevalsrc='1.1*sin(2*PI*(95*t+2.2*(1-exp(-40*t))))*exp(-16*t)*(1-exp(-2500*t))+0.9*(2*random(0)-1)*exp(-70*t)':d=0.8:s=48000,lowpass=f=4200[thump]",
      "aevalsrc='(2*random(1)-1)*(exp(-120*t)+0.5*gte(t,0.012)*exp(-60*(t-0.012)))+0.7*gt(random(2),0.985)*(2*random(3)-1)*exp(-9*t)':d=0.8:s=48000,highpass=f=1800[crack]",
      `aevalsrc='${shards()}':d=0.8:s=48000,highpass=f=2500[tinkle]`,
      `[thump][crack][tinkle]amix=inputs=3:normalize=0,acompressor=threshold=0.06:ratio=10:attack=0.5:release=120:makeup=6,volume=10dB,afade=t=out:st=0.65:d=0.15,${RITUAL_TAIL}`,
    ].join(";"),
  },
  {
    // A short distorted shriek: detuned rising and falling voices through scream formants, clipped hard.
    name: "scream",
    seconds: 1.2,
    lufs: -12,
    graph: [
      // Phase of f(t) = 820 + 700*t - 520*t^2 Hz with a 9 Hz vibrato; three detuned voices, folded through tanh.
      "aevalsrc='st(1,2*PI*(820*t+350*t*t-173.33*t*t*t)+0.9*sin(2*PI*9*t));tanh(5*(sin(ld(1))+0.6*sin(1.011*ld(1)+1)+0.45*sin(2.003*ld(1))+0.3*sin(2.997*ld(1)+2)+0.35*(2*random(0)-1)))*(1-exp(-60*t))*if(lt(t,0.8),1,exp(-(t-0.8)*9))':d=1.2:s=48000",
      "highpass=f=350,equalizer=f=1250:t=q:w=2:g=7,equalizer=f=2900:t=q:w=3:g=6,lowpass=f=9000",
      RITUAL_TAIL,
    ].join(","),
  },

  // Gift box sounds (gift box sprint). "scratch", "thud" and "rattle" come from inside a closed cardboard
  // box, so they are low-passed (muffled by the walls).
  {
    // Nails dragged along the inside of the box: three rough strokes of band-passed noise with stick-slip
    // judder, the last one slower.
    name: "scratch",
    seconds: 1.3,
    lufs: -21,
    graph: [
      "anoisesrc=d=1.3:c=white:a=0.9:seed=51,bandpass=f=1900:w=2200,lowpass=f=3200",
      "volume='(0.3+0.7*pow(abs(sin(2*PI*(46+20*t)*t)),3))*(between(t,0.04,0.34)*sin(PI*(t-0.04)/0.3)+between(t,0.42,0.7)*sin(PI*(t-0.42)/0.28)+0.9*between(t,0.8,1.2)*sin(PI*(t-0.8)/0.4))':eval=frame",
      "equalizer=f=900:t=q:w=2:g=5",
      RITUAL_TAIL,
    ].join(","),
  },
  {
    // One heavy knock from inside the box: a low falling body thump and a dull cardboard slap.
    name: "thud",
    seconds: 0.6,
    lufs: -17,
    graph: [
      "aevalsrc='(1.0*sin(2*PI*(62*t+1.8*(1-exp(-30*t))))*exp(-11*t)+0.35*sin(2*PI*180*t)*exp(-40*t))*(1-exp(-900*t))+0.5*(2*random(0)-1)*exp(-160*t)':d=0.6:s=48000",
      "lowpass=f=900,afade=t=out:st=0.45:d=0.15",
      RITUAL_TAIL,
    ].join(","),
  },
  {
    // The box shaken from inside: irregular knocks against the walls over a loose rattle.
    name: "rattle",
    seconds: 1.6,
    lufs: -15,
    graph: [
      `aevalsrc='${boxKnocks()}':d=1.6:s=48000,lowpass=f=1500[knocks]`,
      "anoisesrc=d=1.6:c=pink:a=0.5:seed=53,bandpass=f=700:w=900,volume='pow(abs(sin(2*PI*13*t)),6)*(0.4+0.6*sin(PI*t/1.6))':eval=frame[rattle]",
      `[knocks][rattle]amix=inputs=2:normalize=0,afade=t=out:st=1.35:d=0.25,${RITUAL_TAIL}`,
    ].join(";"),
  },
  {
    // A small brass latch snapping shut: two metallic clicks with short ringing partials.
    name: "lockclick",
    seconds: 0.4,
    lufs: -22,
    graph: [
      "aevalsrc='(2*random(0)-1)*exp(-900*t)+0.5*(sin(2*PI*2450*t)+0.6*sin(2*PI*3920*t)+0.4*sin(2*PI*5630*t))*exp(-70*t)+gte(t,0.07)*(0.8*(2*random(1)-1)*exp(-1100*(t-0.07))+0.45*(sin(2*PI*2210*(t-0.07))+0.5*sin(2*PI*4410*(t-0.07)))*exp(-55*(t-0.07)))':d=0.4:s=48000",
      "highpass=f=600,afade=t=out:st=0.3:d=0.1",
      RITUAL_TAIL,
    ].join(","),
  },
  {
    // A snug cardboard lid lifted off: soft friction rising, a little suction "fwoop" and a light pop.
    name: "lidlift",
    seconds: 0.9,
    lufs: -24,
    graph: [
      "anoisesrc=d=0.9:c=pink:a=0.8:seed=57,bandpass=f=1100:w=1600,volume='min(1,t/0.35)*if(lt(t,0.55),1,exp(-(t-0.55)*14))*(0.7+0.3*sin(2*PI*21*t))':eval=frame[rub]",
      "aevalsrc='0.6*gte(t,0.52)*sin(2*PI*(210*(t-0.52)+2*(1-exp(-40*(t-0.52)))))*exp(-30*(t-0.52))':d=0.9:s=48000[pop]",
      `[rub][pop]amix=inputs=2:normalize=0,lowpass=f=5000,afade=t=out:st=0.75:d=0.15,${RITUAL_TAIL}`,
    ].join(";"),
  },
  {
    // Wrapping paper peeling and catching: a slow uneven rip with dry fire crackles under it.
    name: "paperpeel",
    seconds: 1.6,
    lufs: -22,
    graph: [
      "aevalsrc='if(lt(random(4),0.002+0.01*t),st(6,pow(random(5),2)),0);0.7*(2*random(3)-1)*(0.15+0.85*ld(6))*min(1,t/0.08)*if(lt(t,1.2),1,exp(-(t-1.2)*8))':d=1.6:s=48000,highpass=f=800,lowpass=f=7000,equalizer=f=3000:t=q:w=1.2:g=3[rip]",
      "aevalsrc='(gt(random(0),0.994))*(0.4+0.6*random(1))*(2*random(2)-1)*min(1,t/0.4)':d=1.6:s=48000,highpass=f=1500[crack]",
      `[rip][crack]amix=inputs=2:normalize=0,afade=t=out:st=1.3:d=0.3,${RITUAL_TAIL}`,
    ].join(";"),
  },
  {
    // The greeting card lifted off the tablecloth (and laid back down): a soft dry slide of card stock on
    // cloth, then a faint papery tick as it leaves the table.
    name: "cardlift",
    seconds: 0.35,
    lufs: -27,
    graph: [
      "anoisesrc=d=0.35:c=pink:a=0.8:seed=61,highpass=f=900,lowpass=f=6000,volume='min(1,t/0.05)*if(lt(t,0.16),1,exp(-(t-0.16)*28))':eval=frame[slide]",
      "aevalsrc='0.35*gte(t,0.15)*(2*random(0)-1)*exp(-420*(t-0.15))':d=0.35:s=48000,highpass=f=1800[tick]",
      `[slide][tick]amix=inputs=2:normalize=0,afade=t=out:st=0.28:d=0.07,${RITUAL_TAIL}`,
    ].join(";"),
  },
  {
    // The card turned over in the air: a quick swish of air with a light flick of the stiff card at the end.
    name: "cardflip",
    seconds: 0.4,
    lufs: -26,
    graph: [
      "anoisesrc=d=0.4:c=white:a=0.7:seed=63,bandpass=f=2400:w=2600,volume='pow(sin(PI*min(1,t/0.26)),2)*if(lt(t,0.26),1,0)':eval=frame[swish]",
      "aevalsrc='0.5*gte(t,0.24)*((2*random(1)-1)*exp(-600*(t-0.24))+0.6*sin(2*PI*1350*(t-0.24))*exp(-90*(t-0.24)))':d=0.4:s=48000,highpass=f=700[flick]",
      `[swish][flick]amix=inputs=2:normalize=0,afade=t=out:st=0.34:d=0.06,${RITUAL_TAIL}`,
    ].join(";"),
  },
  {
    // "Summon the demon": one deep boom from under the table, as if something woke, with a slow low tail.
    // No hiss and no breath.
    name: "summon",
    seconds: 1.4,
    lufs: -20,
    graph: [
      "aevalsrc='(0.9*sin(2*PI*(46*t+5*(1-exp(-6*t))))+0.45*sin(2*PI*(69*t+5*(1-exp(-6*t)))))*(1-exp(-120*t))*exp(-2.6*t)':d=1.4:s=48000[boom]",
      "anoisesrc=d=1.4:c=brown:a=0.6:seed=65,lowpass=f=260,volume='(1-exp(-40*t))*exp(-3.2*t)':eval=frame[rumble]",
      `[boom][rumble]amix=inputs=2:normalize=0,lowpass=f=900,afade=t=out:st=1.1:d=0.3,${RITUAL_TAIL}`,
    ].join(";"),
  },
  {
    // Wish "Open the gift": the one sound of the Wish opening (team decision 2026-12-04). A soft cardboard
    // pop, a quick rising slide whistle, and three bright bells tumbling up (G5, C6, E6).
    name: "giftopen",
    seconds: 1.2,
    lufs: -22,
    graph: [
      "aevalsrc='(0.8*(2*random(0)-1)*exp(-70*t)+0.5*sin(2*PI*(150*t+1.6*(1-exp(-40*t))))*exp(-22*t))*(1-exp(-2500*t))':d=1.2:s=48000,highpass=f=90,lowpass=f=5000[pop]",
      "aevalsrc='0.3*gte(t,0.05)*lt(t,0.36)*sin(2*PI*(620*(t-0.05)+1250*pow(t-0.05,2)))*sin(PI*min(1,(t-0.05)/0.31))':d=1.2:s=48000[slide]",
      `aevalsrc='${bell(783.99, 0.3, 0.32)}+${bell(1046.5, 0.39, 0.3)}+${bell(1318.5, 0.48, 0.3)}':d=1.2:s=48000,aecho=0.8:0.7:45|80:0.2|0.12[bells]`,
      `[pop][slide][bells]amix=inputs=3:normalize=0,lowpass=f=7500,afade=t=out:st=0.95:d=0.25,${RITUAL_TAIL}`,
    ].join(";"),
  },
  {
    // Wish: the letter jumps out of the dark after 3, 2, 1. One punchy "boom" (a falling kick with a dry
    // crack on top) that makes you jump, then nothing worse.
    name: "wishboom",
    seconds: 1.1,
    lufs: -17,
    graph: [
      "aevalsrc='(0.95*sin(2*PI*(62*t+9*(1-exp(-18*t))))+0.35*sin(2*PI*(124*t+18*(1-exp(-18*t)))))*(1-exp(-900*t))*exp(-3.4*t)':d=1.1:s=48000[kick]",
      "anoisesrc=d=1.1:c=white:a=0.9:seed=71,highpass=f=1200,lowpass=f=7000,volume='exp(-38*t)':eval=frame[crack]",
      "anoisesrc=d=1.1:c=brown:a=0.7:seed=73,lowpass=f=320,volume='(1-exp(-60*t))*exp(-4.5*t)':eval=frame[body]",
      `[kick][crack][body]amix=inputs=3:normalize=0,afade=t=out:st=0.8:d=0.3,${RITUAL_TAIL}`,
    ].join(";"),
  },
];

/** Knocks for "rattle": about 11 irregular hits on the box walls, low and woody, the middle ones loudest. */
function boxKnocks(): string {
  let seed = 19;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const terms: string[] = [];
  let t0 = 0.03;
  while (t0 < 1.4) {
    const a = ((0.5 + 0.5 * rnd()) * (0.6 + 0.4 * Math.sin((Math.PI * t0) / 1.4))).toFixed(2);
    const f = Math.round(85 + 70 * rnd());
    const u = `(t-${t0.toFixed(3)})`;
    terms.push(`gte(t,${t0.toFixed(3)})*${a}*(sin(2*PI*${f}*${u}*(1+3*exp(-50*${u})))*exp(-24*${u})+0.4*(2*random(${terms.length % 8})-1)*exp(-300*${u}))`);
    t0 += 0.07 + 0.14 * rnd();
  }
  return terms.join("+");
}

/** Fingertip taps for "crawl": about 16 irregular hits, each a click, a wet low thud and a short squelch. */
function crawlTaps(): string {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const terms: string[] = [];
  let t0 = 0.02;
  while (t0 < 0.9) {
    const a = (0.55 + 0.45 * rnd()).toFixed(2);
    const f = Math.round(170 + 160 * rnd());
    const u = `(t-${t0.toFixed(3)})`;
    terms.push(`gte(t,${t0.toFixed(3)})*${a}*(sin(2*PI*${f}*${u}*(1+6*exp(-60*${u})))*exp(-55*${u})+0.6*(2*random(${terms.length % 8})-1)*exp(-260*${u}))`);
    t0 += 0.035 + 0.05 * rnd();
  }
  return terms.join("+");
}

/** Glass shards for "slam": damped high partials falling at staggered times after the crack. */
function shards(): string {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const terms: string[] = [];
  for (let i = 0; i < 9; i++) {
    const t0 = (0.04 + 0.55 * rnd() * rnd()).toFixed(3);
    const f = Math.round(3200 + 4200 * rnd());
    const a = (0.12 + 0.18 * rnd()).toFixed(2);
    terms.push(`gte(t,${t0})*${a}*sin(2*PI*${f}*(t-${t0}))*exp(-38*(t-${t0}))`);
  }
  return terms.join("+");
}

/** Sounds that land with the scare are held to the jumpscare spike limit too. */
const SCARE_SOUNDS = new Set(["sting", "slam", "scream"]);

/** Duration of the written file in seconds, read back with ffprobe. */
async function fileSeconds(file: string): Promise<number | null> {
  const res = await ffprobe(["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const s = Number(res.stdout.trim());
  return res.code === 0 && Number.isFinite(s) ? s : null;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const fails: string[] = [];
  // `npm run sfx:generate -- cardlift cardflip` rebuilds only the named sounds.
  const only = new Set(process.argv.slice(2));
  for (const s of SFX.filter((x) => only.size === 0 || only.has(x.name))) {
    const file = path.join(OUT, `${s.name}.m4a`);
    const peak = AUDIO.peakCapDbtp - 1;
    const res = await ffmpeg([
      "-y",
      "-filter_complex",
      `${s.graph};[out]loudnorm=I=${s.lufs}:TP=${peak}:LRA=11,alimiter=limit=${Math.pow(10, peak / 20).toFixed(3)}:level=disabled,aresample=48000[a]`,
      "-map",
      "[a]",
      "-t",
      String(s.seconds),
      "-ac",
      "2",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      file,
    ]);
    if (res.code !== 0) throw new Error(`ffmpeg failed for ${s.name}: ${res.stderr.slice(-400)}`);
    const m = await measureLoudness(file);
    if (!m) {
      fails.push(`${s.name}: loudness could not be measured`);
      continue;
    }
    const secs = await fileSeconds(file);
    const line = `${s.name}.m4a  ${secs === null ? "duration unknown" : `${secs.toFixed(3)} s`}, integrated ${m.integratedLufs} LUFS, true peak ${m.truePeakDbtp} dBTP, short-term max ${m.shortTermMaxLufs} LUFS, momentary max ${m.momentaryMaxLufs} LUFS`;
    console.log(line);
    if (m.truePeakDbtp > AUDIO.peakCapDbtp) fails.push(`${s.name}: true peak ${m.truePeakDbtp} dBTP is over ${AUDIO.peakCapDbtp}`);
    if (m.shortTermMaxLufs > AUDIO.shortTermLimitLufs) fails.push(`${s.name}: short-term ${m.shortTermMaxLufs} LUFS is over ${AUDIO.shortTermLimitLufs}`);
    // The jumpscare sting is held to the jumpscare spike limit too.
    if (SCARE_SOUNDS.has(s.name) && m.momentaryMaxLufs > AUDIO.scareMomentaryLimitLufs) fails.push(`${s.name}: momentary ${m.momentaryMaxLufs} LUFS is over ${AUDIO.scareMomentaryLimitLufs}`);
  }
  if (fails.length) {
    for (const f of fails) console.error(`FAIL ${f}`);
    process.exit(1);
  }
  console.log("OK: every sound effect is within the Peak_Cap and the Short_Term_Limit.");
}

main().catch((e) => {
  console.error(`FAIL ${(e as Error).message}`);
  process.exit(1);
});
