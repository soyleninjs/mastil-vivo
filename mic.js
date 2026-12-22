// Micrófono: entrega (tiempo, nota o null, ataque, volumen) unas 40 veces por segundo
let micStream, micTimer;
async function startMic(onFrame) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  stopMic();
  micStream = stream;
  const ac = audio(), an = ac.createAnalyser();
  an.fftSize = 2048;
  ac.createMediaStreamSource(stream).connect(an); // nunca a las bocinas
  const buf = new Float32Array(an.fftSize);
  let prev = 0, mutedUntil = 0, floor = .004;
  micTimer = setInterval(() => {
    an.getFloatTimeDomainData(buf);
    const t = ac.currentTime, vol = rms(buf.subarray(buf.length - 1024));
    floor = Math.min(vol + .001, floor * 1.02 + .00002); // ruido de fondo del cuarto
    const loud = vol > Math.max(.008, floor * 3);
    const onset = loud && vol > prev * 1.4 && t > mutedUntil;
    if (onset) mutedUntil = t + .09;
    prev = vol;
    const hz = loud ? detectPitch(buf, ac.sampleRate) : null;
    onFrame(t, hz ? midiFloat(hz) : null, onset, vol);
  }, 25);
}
function stopMic() {
  clearInterval(micTimer);
  micStream?.getTracks().forEach(t => t.stop());
  micStream = null;
}
