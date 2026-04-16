/** Microphone capture for Frontier PTT */

import { getUserMediaBlockedReason } from "@/lib/secureContext";

export async function getMicStream(): Promise<MediaStream> {
  const blocked = getUserMediaBlockedReason();
  if (blocked) throw new Error(blocked);
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("getUserMedia is not available in this browser.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: false,
  });
  stream.getAudioTracks().forEach((t) => {
    t.enabled = false;
  });
  return stream;
}

export function setMicTransmitting(stream: MediaStream | null, on: boolean): void {
  if (!stream) return;
  stream.getAudioTracks().forEach((t) => {
    t.enabled = on;
  });
}
