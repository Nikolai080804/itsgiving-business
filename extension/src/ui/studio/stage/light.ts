/** How bright the picture is on average, 0..255. Looked at rarely and very small. */
const EVERY_MS = 700;
const SIZE = { width: 16, height: 9 };

export class LightMeter {
  #c = Object.assign(document.createElement('canvas'), SIZE).getContext('2d', { willReadFrequently: true });
  #at = -Infinity;
  #value: number | null = null;

  read(video: HTMLVideoElement | null, now: number): number | null {
    if (now - this.#at < EVERY_MS || !this.#c || !video?.videoWidth) return this.#value;
    this.#at = now;
    this.#c.drawImage(video, 0, 0, SIZE.width, SIZE.height);
    const { data } = this.#c.getImageData(0, 0, SIZE.width, SIZE.height);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    return (this.#value = sum / (SIZE.width * SIZE.height));
  }
}
