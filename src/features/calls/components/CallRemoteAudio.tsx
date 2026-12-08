import type { RemoteAudioTrack } from "livekit-client";
import { useEffect, useRef } from "react";

/** One hidden <audio> per remote participant. LiveKit needs an element to play
 * a remote track on, and one element per track lets the speaker toggle set the
 * volume for everybody without a shared sink. */
export function CallRemoteAudio({ track }: { track: RemoteAudioTrack | null }) {
  const ref = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || !track) return;
    track.attach(element);
    return () => {
      track.detach(element);
    };
  }, [track]);

  return (
    // biome-ignore lint/a11y/useMediaCaption: remote call audio is a live stream with no caption track
    <audio ref={ref} autoPlay tabIndex={-1} className="call-remote-audio" />
  );
}
