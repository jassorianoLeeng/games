/* =========================================================
   CONEXIÓN MODO LOCAL (SIN INTERNET • WI-FI + QR LIGERO)
   ========================================================= */

function crearOfertaLocalQR() {
    miTurno = true;
    setupWebRTC();

    window.dataChannel = window.peerConnection.createDataChannel("juego-p2p");
    configurarCanalDatos();

    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) contenedor.innerHTML = `<p style="color:#38bdf8;">⏳ Generando QR de sala...</p>`;

    const pintarQRHost = () => {
        if (!window.peerConnection.localDescription || window.qrGenerado) return;
        window.qrGenerado = true;

        const tokenOferta = empaquetarSDP(window.peerConnection.localDescription);
        const urlInvitacion = `${obtenerURLBaseLocal()}?modo=local&nivel=${nivelActual}&offer=${tokenOferta}`;

        contenedor.innerHTML = `
            <p style="font-weight:bold; color:#38bdf8;">1️⃣ Escanea este QR con la cámara del otro móvil:</p>
            <div id="qr-box"></div>
            <p style="font-weight:bold; color:#38bdf8; margin-top:14px;">2️⃣ Cuando el invitado tenga su QR, hazle una foto aquí:</p>
            <input type="file" id="input-foto-qr" accept="image/*" capture="environment" style="display:none;" onchange="leerQRDesdeFoto(this)">
            <button type="button" onclick="document.getElementById('input-foto-qr').click()" class="btn-menu local">
                📷 Escanear QR de Respuesta
            </button>
            <div id="estado-escaneo" style="margin-top:8px; font-size:0.9em;"></div>
        `;

        new QRCode(document.getElementById("qr-box"), {
            text: urlInvitacion,
            width: 240,
            height: 240,
            correctLevel: QRCode.CorrectLevel.L
        });
    };

    window.peerConnection.onicecandidate = e => { if (!e.candidate) pintarQRHost(); };
    window.peerConnection.createOffer()
        .then(offer => window.peerConnection.setLocalDescription(offer))
        .then(() => setTimeout(pintarQRHost, 1200));
}

function unirseSalaLocalQR() {
    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) {
        contenedor.innerHTML = `<p style="color:#cbd5e1; font-size:0.95em;">📱 Abre la cámara normal de tu móvil y apunta al QR de la pantalla del Anfitrión.</p>`;
    }
}

function procesarOfertaDesdeURL(tokenOferta) {
    miTurno = false;
    setupWebRTC();

    window.peerConnection.ondatachannel = e => {
        window.dataChannel = e.channel;
        configurarCanalDatos();
    };

    const oferta = desempaquetarSDP(tokenOferta);
    if (oferta && oferta.sdp) {
        oferta.sdp = oferta.sdp.replace(/[a-zA-Z0-9-]+\.local/g, '172.20.10.1');
    }

    const lanzarQRRespuesta = () => {
        if (!window.peerConnection.localDescription || window.qrGenerado) return;
        window.qrGenerado = true;

        const datosRespuesta = empaquetarRespuestaLigera(window.peerConnection.localDescription);
        const contenedor = document.getElementById('webrtc-flow');
        contenedor.innerHTML = `
            <p style="text-align:center; font-weight:bold; color:#059669;">¡Listo! Hazle una foto a este QR ligero desde el Anfitrión:</p>
            <div id="qr-box"></div>
            <p style="text-align:center; font-size:0.8em; color:#64748b;">QR ligero: ${datosRespuesta.length} caracteres</p>
        `;

        new QRCode(document.getElementById("qr-box"), {
            text: datosRespuesta,
            width: 260,
            height: 260,
            correctLevel: QRCode.CorrectLevel.L
        });
    };

    window.peerConnection.onicecandidate = e => { if (!e.candidate) lanzarQRRespuesta(); };
    window.peerConnection.setRemoteDescription(new RTCSessionDescription(oferta))
        .then(() => window.peerConnection.createAnswer())
        .then(ans => window.peerConnection.setLocalDescription(ans))
        .then(() => setTimeout(lanzarQRRespuesta, 1200));
}
