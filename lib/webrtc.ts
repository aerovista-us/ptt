/**
 * WebRTC helpers: host-only ICE (no STUN/TURN), PTT via track enable.
 */

export function createHostOnlyPeerConnection(): RTCPeerConnection {
  return new RTCPeerConnection({ iceServers: [] });
}

export function attachLocalAudioTracks(
  pc: RTCPeerConnection,
  stream: MediaStream,
): void {
  if (pc.getSenders().some((s) => s.track?.kind === "audio")) return;
  stream.getTracks().forEach((track) => {
    pc.addTrack(track, stream);
  });
}

export async function createOfferWithAudio(
  pc: RTCPeerConnection,
): Promise<RTCSessionDescriptionInit> {
  const offer = await pc.createOffer({
    offerToReceiveAudio: true,
    offerToReceiveVideo: false,
  });
  await pc.setLocalDescription(offer);
  return offer;
}

export async function createAnswerWithAudio(
  pc: RTCPeerConnection,
): Promise<RTCSessionDescriptionInit> {
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  return answer;
}

export function wireIceCandidateSender(
  pc: RTCPeerConnection,
  send: (candidate: RTCIceCandidateInit | null) => void,
): () => void {
  const handler = (ev: RTCPeerConnectionIceEvent) => {
    send(ev.candidate ? ev.candidate.toJSON() : null);
  };
  pc.addEventListener("icecandidate", handler);
  return () => pc.removeEventListener("icecandidate", handler);
}
