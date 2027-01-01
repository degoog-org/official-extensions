const RATE = 16_000;
const CHUNK = 800;
const BLOCK = 128;
const SILENCE = new Float32Array(BLOCK);

const _loudness = (samples) =>
  Math.sqrt(
    samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length,
  );

class VoiceSearchCapture extends AudioWorkletProcessor {
  chunk = new Float32Array(CHUNK);
  filled = 0;
  perSample = Math.max(1, sampleRate / RATE);
  due = this.perSample;
  sum = 0;
  count = 0;
  hasHeard = false;

  process([[sound] = []]) {
    this.hasHeard ||= sound !== undefined;
    if (this.hasHeard) for (const value of sound ?? SILENCE) this.take(value);
    return true;
  }

  take(value) {
    this.sum += value;
    this.count += 1;
    this.due -= 1;
    if (this.due > 0) return;
    this.due += this.perSample;
    this.chunk[this.filled++] = this.sum / this.count;
    this.sum = 0;
    this.count = 0;
    if (this.filled === CHUNK) this.send();
  }

  send() {
    const samples = this.chunk;
    this.port.postMessage({ samples, loudness: _loudness(samples) }, [
      samples.buffer,
    ]);
    this.chunk = new Float32Array(CHUNK);
    this.filled = 0;
  }
}

registerProcessor("voice-search-capture", VoiceSearchCapture);
