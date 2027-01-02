/**
 * Ambient background sound for the Liora world.
 *
 * The requested track ("I Could Be The One" ambient) is copyrighted music and
 * cannot be bundled into this open-source repository, so this module plays a
 * procedurally generated ambient soundscape with the Web Audio API instead.
 * It starts only after an explicit user gesture and can be muted at any time.
 */

export interface AmbientController {
    readonly playing: boolean;
    start(): Promise<void>;
    stop(): void;
    toggle(): Promise<void>;
    destroy(): void;
}

const CHORDS: number[][] = [
    [130.81, 196.0, 261.63, 329.63],
    [110.0, 164.81, 220.0, 261.63],
    [98.0, 146.83, 196.0, 246.94],
    [87.31, 130.81, 174.61, 220.0],
];

const CHORD_DURATION = 9;
const FADE = 2.8;

export function createAmbientSound(): AmbientController {
    let context: AudioContext | null = null;
    let master: GainNode | null = null;
    let playing = false;
    let destroyed = false;
    let chordTimer = 0;
    let activeVoices: OscillatorNode[] = [];
    let noiseSource: AudioBufferSourceNode | null = null;

    const buildNoise = (audio: AudioContext): AudioBuffer => {
        const length = audio.sampleRate * 4;
        const buffer = audio.createBuffer(1, length, audio.sampleRate);
        const data = buffer.getChannelData(0);
        let last = 0;
        for (let i = 0; i < length; i += 1) {
            const white = Math.random() * 2 - 1;
            last = (last + 0.02 * white) / 1.02;
            data[i] = last * 3.2;
        }
        return buffer;
    };

    const scheduleChord = () => {
        if (!context || !master || destroyed) return;
        const chord = CHORDS[Math.floor(Math.random() * CHORDS.length)];
        const now = context.currentTime;
        chord.forEach((frequency, index) => {
            const osc = context!.createOscillator();
            osc.type = index === 0 ? "triangle" : "sine";
            osc.frequency.value = frequency * (index === 0 ? 0.5 : 1);
            const gain = context!.createGain();
            const peak = 0.05 - index * 0.008;
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(peak, now + FADE);
            gain.gain.setValueAtTime(peak, now + CHORD_DURATION - FADE);
            gain.gain.linearRampToValueAtTime(0.0001, now + CHORD_DURATION);
            osc.connect(gain).connect(master!);
            osc.start(now);
            osc.stop(now + CHORD_DURATION + 0.1);
            activeVoices.push(osc);
        });
        chordTimer = window.setTimeout(scheduleChord, CHORD_DURATION * 1000 - 400);
    };

    const start = async () => {
        if (playing || destroyed) return;
        if (!context) {
            const AudioContextClass =
                window.AudioContext ??
                (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!AudioContextClass) return;
            context = new AudioContextClass();
            master = context.createGain();
            master.gain.value = 0;
            master.connect(context.destination);
            noiseSource = context.createBufferSource();
            noiseSource.buffer = buildNoise(context);
            noiseSource.loop = true;
            const noiseFilter = context.createBiquadFilter();
            noiseFilter.type = "lowpass";
            noiseFilter.frequency.value = 420;
            const noiseGain = context.createGain();
            noiseGain.gain.value = 0.012;
            noiseSource.connect(noiseFilter).connect(noiseGain).connect(master);
            noiseSource.start();
        }
        if (context.state === "suspended") await context.resume();
        if (!master || !context) return;
        playing = true;
        master.gain.cancelScheduledValues(context.currentTime);
        master.gain.setTargetAtTime(0.5, context.currentTime, 1.2);
        activeVoices = [];
        scheduleChord();
    };

    const stop = () => {
        if (!playing || !context || !master) return;
        playing = false;
        window.clearTimeout(chordTimer);
        master.gain.setTargetAtTime(0.0001, context.currentTime, 0.4);
        const voices = activeVoices;
        activeVoices = [];
        window.setTimeout(() => {
            voices.forEach((voice) => {
                try {
                    voice.stop();
                } catch {
                    // Voice already stopped.
                }
            });
        }, 1600);
    };

    return {
        get playing() {
            return playing;
        },
        start,
        stop,
        async toggle() {
            if (playing) stop();
            else await start();
        },
        destroy() {
            destroyed = true;
            window.clearTimeout(chordTimer);
            stop();
            noiseSource?.stop();
            void context?.close();
            context = null;
        },
    };
}
