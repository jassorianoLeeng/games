/* =========================================================
   DIAGNÓSTICO DE RED Y CUENTA ATRÁS SINCRONIZADA (SALA)
   ========================================================= */

function iniciarDiagnosticoRed() {
    let caja = document.getElementById('debug-webrtc');
    if (!caja) {
        caja = document.createElement('div');
        caja.id = 'debug-webrtc';
        caja.style.cssText = 'background:#0f172a; color:#38bdf8; font-family:monospace; font-size:11px; padding:10px; border-radius:8px; margin-top:10px; text-align:left; line-height:1.4;';
        const panel = document.getElementById('network-panel');
        if (panel) panel.appendChild(caja);
    }

    setInterval(() => {
        const pc = window.peerConnection;
        if (!pc) return;
        const sig = pc.signalingState;
        const ice = pc.iceConnectionState;
        const gather = pc.iceGatheringState;
        const ch = window.dataChannel ? window.dataChannel.readyState : 'sin canal';

        const sdpLocal = pc.localDescription ? pc.localDescription.sdp : '';
        const cands = sdpLocal.split('\r\n')
            .filter(l => l.startsWith('a=candidate'))
            .map(l => l.split(' ')[4] + ':' + l.split(' ')[5]);

        caja.innerHTML = `
            <strong>🔍 DIAGNÓSTICO EN VIVO:</strong><br>
            • Señalización: <strong>${sig}</strong><br>
            • Red ICE: <strong>${ice}</strong> (Recogida: ${gather})<br>
            • Canal Datos: <strong>${ch}</strong><br>
            • Mis rutas: <strong>${cands.join(', ') || 'ninguna'}</strong>
        `;
    }, 1000);
}

function mostrarPantallaDiagnostico() {
    const modal = document.getElementById('diagnostico-modal');
    if (!modal) return;

    const tituloModal = modal.querySelector('.modal-title');
    const caja = document.getElementById('diagnostico-contenido');
    const btn = document.getElementById('btn-ok-diagnostico');

    modal.style.display = 'flex';

    // Si es el Invitado: ocultamos el diagnóstico técnico y el botón
    if (!miTurno) {
        tituloModal.innerText = "📡 CONEXIÓN ESTABLECIDA";
        tituloModal.style.color = "#4ade80";
        if (btn) btn.style.display = "none";
        caja.style.textAlign = "center";
        caja.style.fontSize = "1em";
        caja.innerHTML = `
            <p style="margin: 10px 0; color: #f8fafc;">
                ⏳ <strong>Esperando a que el Anfitrión abra el catálogo de juegos...</strong>
            </p>
        `;
        return;
    }

    // Si es el Anfitrión: mostramos el diagnóstico técnico completo y el botón OK
    tituloModal.innerText = "🔍 DIAGNÓSTICO DE CONEXIÓN";
    tituloModal.style.color = "#38bdf8";
    if (btn) btn.style.display = "inline-block";
    caja.style.textAlign = "left";
    caja.style.fontSize = "0.8em";

    const pc = window.peerConnection;
    const sdpLocal = pc && pc.localDescription ? pc.localDescription.sdp : '';
    const sdpRemoto = pc && pc.remoteDescription ? pc.remoteDescription.sdp : '';

    const rutasLocales = sdpLocal.split('\r\n')
        .filter(l => l.startsWith('a=candidate'))
        .map(l => l.split(' ')[4] + ':' + l.split(' ')[5]);

    const rutasRemotas = sdpRemoto.split('\r\n')
        .filter(l => l.startsWith('a=candidate'))
        .map(l => l.split(' ')[4] + ':' + l.split(' ')[5]);

    const ocultoLocal = rutasLocales.some(r => r.includes('.local'));
    const motivo = (modoJuego === 'internet')
        ? "Enlace P2P establecido a través de servidores STUN públicos."
        : (ocultoLocal
            ? "Safari ocultó tu IP (.local) y se resolvió usando la subred fija 172.20.10.x."
            : "Conexión directa por IP local sin bloqueo mDNS.");

    caja.innerHTML = `
        <strong>• Rol:</strong> Anfitrión (Jugador 1)<br>
        <strong>• Modo de sala:</strong> ${modoJuego === 'internet' ? 'Internet (WhatsApp)' : 'Local (Wi-Fi / QR)'}<br>
        <strong>• Estado ICE:</strong> <span style="color:#4ade80;">${pc ? pc.iceConnectionState : '-'}</span><br>
        <strong>• Canal de datos:</strong> <span style="color:#4ade80;">${window.dataChannel ? window.dataChannel.readyState : '-'}</span><br>
        <strong>• Mis rutas:</strong> ${rutasLocales.join(', ') || 'ninguna'}<br>
        <strong>• Rutas rival:</strong> ${rutasRemotas.join(', ') || 'ninguna'}<br>
        <hr style="border-color:#334155; margin:8px 0;">
        <span style="color:#38bdf8;"><strong>💡 Por qué funcionó:</strong> ${motivo}</span>
    `;
}

function confirmarInicioPartida() {
    if (window.dataChannel && window.dataChannel.readyState === 'open') {
        window.dataChannel.send(JSON.stringify({ tipo: 'iniciar_20s' }));
    }
    arrancarCuentaAtras20Segundos();
}

function arrancarCuentaAtras20Segundos() {
    const btn = document.getElementById('btn-ok-diagnostico');
    const aviso = document.getElementById('cuenta-atras-inicio');
    const spanSeg = document.getElementById('seg-inicio');

    if (!aviso || aviso.style.display === 'block') return;

    if (btn) btn.style.display = 'none';
    aviso.style.display = 'block';

    let segundos = 10;
    spanSeg.innerText = segundos;

    const intervalo = setInterval(() => {
        segundos--;
        spanSeg.innerText = segundos;

        if (segundos <= 0) {
            clearInterval(intervalo);
            const modal = document.getElementById('diagnostico-modal');
            if (modal) modal.style.display = 'none';
            if (typeof iniciarPartidaJuego === 'function') {
                iniciarPartidaJuego();
            }
        }
    }, 1000);
}
