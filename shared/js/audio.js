let audioCtx = null;
if (navigator.audioSession) {
    navigator.audioSession.type = 'playback';
}

function iniciarAudioNativo() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
}

function reproducirSonido(tipo) {
    iniciarAudioNativo();
    if (!audioCtx) return;

    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.connect(g);
    g.connect(audioCtx.destination);

    if (tipo === 'agua') {
        o.type = 'sine';
        o.frequency.setValueAtTime(350, audioCtx.currentTime);
        o.frequency.exponentialRampToValueAtTime(60, audioCtx.currentTime + 0.25);
        g.gain.setValueAtTime(0.2, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
        o.start();
        o.stop(audioCtx.currentTime + 0.25);
    } else {
        o.type = 'triangle';
        o.frequency.setValueAtTime(140, audioCtx.currentTime);
        o.frequency.linearRampToValueAtTime(30, audioCtx.currentTime + 0.35);
        g.gain.setValueAtTime(0.4, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
        o.start();
        o.stop(audioCtx.currentTime + 0.35);
    }
}

function tocarMelodia(notas, duraciones) {
    iniciarAudioNativo();
    if (!audioCtx) return;

    let tiempoActual = audioCtx.currentTime;
    notas.forEach((freq, i) => {
        if (freq > 0) {
            const o = audioCtx.createOscillator();
            const g = audioCtx.createGain();
            o.type = 'sine';
            o.frequency.setValueAtTime(freq, tiempoActual);
            o.connect(g);
            g.connect(audioCtx.destination);
            g.gain.setValueAtTime(0.15, tiempoActual);
            g.gain.exponentialRampToValueAtTime(0.001, tiempoActual + duraciones[i] - 0.05);
            o.start(tiempoActual);
            o.stop(tiempoActual + duraciones[i]);
        }
        tiempoActual += duraciones[i];
    });
}
