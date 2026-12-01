/**
 * npm run sfx:generate
 * Synthesizes the short sound effects the Player plays (Requirement 39.2): the envelope opening, the card
 * flying in, the burn and the card jumpscare. Everything is generated from noise and sine waves, so the
 * files are original. Each file is limited, normalized and measured against the Peak_Cap and the
 * Short_Term_Limit, and the script exits nonzero if one breaks a limit.
 */
import fs from "node:fs";
import path from "node:path";
import { AUDIO } from "../lib/config";
import { ffmpeg } from "../lib/media/ffmpeg";
import { measureLoudness } from "../lib/media/measure";

const OUT = path.join(process.cwd(), "public", "sfx");

interface Sfx {
  name: string;
  seconds: number;
  /** An ffmpeg filtergraph that ends in [out]. */
  graph: string;
  /** Integrated loudness target before limiting. */
  lufs: number;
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
];

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const fails: string[] = [];
  for (const s of SFX) {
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
    const line = `${s.name}.m4a  integrated ${m.integratedLufs} LUFS, true peak ${m.truePeakDbtp} dBTP, short-term max ${m.shortTermMaxLufs} LUFS, momentary max ${m.momentaryMaxLufs} LUFS`;
    console.log(line);
    if (m.truePeakDbtp > AUDIO.peakCapDbtp) fails.push(`${s.name}: true peak ${m.truePeakDbtp} dBTP is over ${AUDIO.peakCapDbtp}`);
    if (m.shortTermMaxLufs > AUDIO.shortTermLimitLufs) fails.push(`${s.name}: short-term ${m.shortTermMaxLufs} LUFS is over ${AUDIO.shortTermLimitLufs}`);
    // The jumpscare sting is held to the jumpscare spike limit too.
    if (s.name === "sting" && m.momentaryMaxLufs > AUDIO.scareMomentaryLimitLufs) fails.push(`sting: momentary ${m.momentaryMaxLufs} LUFS is over ${AUDIO.scareMomentaryLimitLufs}`);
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
