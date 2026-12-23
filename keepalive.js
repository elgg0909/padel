export const RETRY_DELAYS_MS = [1000, 3000, 10000, 30000];

export function longestGap(lastBeat, now) {
  if (!Number.isFinite(lastBeat) || !Number.isFinite(now) || lastBeat < 0 || now < 0) return 0;
  return Math.max(0, now - lastBeat);
}

export function makeKeepAliveWav() {
  const sampleRate = 8000;
  const seconds = 60;
  const samples = sampleRate * seconds;
  const dataSize = samples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const write = (offset, value) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  write(0, "RIFF"); view.setUint32(4, 36 + dataSize, true); write(8, "WAVE"); write(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); write(36, "data"); view.setUint32(40, dataSize, true);
  for (let i = 0; i < samples; i++) view.setInt16(44 + i * 2, Math.round(260 * Math.sin(2 * Math.PI * 40 * i / sampleRate)), true);
  return buffer;
}
