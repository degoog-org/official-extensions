const SOUND = {
  channelCount: 1,
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

export const canListen = () =>
  Boolean(navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode);

export const openMicrophone = async (audio, captureFile, onSound) => {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: SOUND });
  const close = () => {
    for (const track of stream.getTracks()) track.stop();
    void audio.close();
  };
  try {
    await audio.audioWorklet.addModule(captureFile);
    const capture = new AudioWorkletNode(audio, "voice-search-capture");
    const mute = new GainNode(audio, { gain: 0 });
    audio
      .createMediaStreamSource(stream)
      .connect(capture)
      .connect(mute)
      .connect(audio.destination);
    capture.port.onmessage = ({ data }) => onSound(data);
    void audio.resume();
    return close;
  } catch (err) {
    close();
    throw err;
  }
};
