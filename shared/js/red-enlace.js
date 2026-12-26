/* =========================================================
   MOTOR WEBRTC COMPARTIDO (MODO LOCAL QR + INTERNET WHATSAPP)
   ========================================================= */

window.peerConnection = window.peerConnection || null;
window.dataChannel = window.dataChannel || null;
window.qrGenerado = false;

function setupWebRTC() {
    if (window.peerConnection) window.peerConnection.close();
    window.qrGenerado = false;

    const stunPrincipal = 'stun:' + 'stun.l.' + 'google.com:19302';
    const stunSecundario = 'stun:' + 'stun1.l.' + 'google.com:19302';

    const config = (modoJuego === 'internet')
        ? { iceServers: [{ urls: stunPrincipal }, { urls: stunSecundario }] }
        : { iceServers: [] };

    window.peerConnection = new RTCPeerConnection(config);

    if (typeof iniciarDiagnosticoRed === 'function') {
        iniciarDiagnosticoRed();
    }
}

function configurarCanalDatos() {
    window.dataChannel.onopen = () => {
        const netPanel = document.getElementById('network-panel');
        const lvlSel = document.getElementById('level-selector');
        if (netPanel) netPanel.style.display = 'none';
        if (lvlSel) lvlSel.style.display = 'none';

        if (typeof mostrarPantallaDiagnostico === 'function') {
            mostrarPantallaDiagnostico();
        } else if (typeof iniciarPartidaJuego === 'function') {
            iniciarPartidaJuego();
        }
    };

    window.dataChannel.onmessage = e => {
        const msg = JSON.parse(e.data);
        if (msg.tipo === 'iniciar_20s' && typeof arrancarCuentaAtras20Segundos === 'function') {
            arrancarCuentaAtras20Segundos();
        } else if (typeof procesarMensajeJuego === 'function') {
            procesarMensajeJuego(msg);
        }
    };
}

function crearPartida() {
    crearOferta();
}

// =========================================================
// 1. FLUJO DEL ANFITRIÓN (JUGADOR 1)
// =========================================================
function crearOferta() {
    miTurno = true;
    setupWebRTC();

    window.dataChannel = window.peerConnection.createDataChannel("juego-p2p");
    configurarCanalDatos();

    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) {
        contenedor.innerHTML = `<p style="color:#38bdf8;">⏳ Generando enlace de conexión...</p>`;
    }

    const mostrarUIAnfitrion = () => {
        if (!window.peerConnection.localDescription || window.qrGenerado) return;
        window.qrGenerado = true;

        const tokenOferta = empaquetarSDP(window.peerConnection.localDescription);
        const baseURL = (typeof obtenerURLBase === 'function') ? obtenerURLBase() : obtenerURLBaseLocal();
        const urlInvitacion = `${baseURL}?modo=${modoJuego}&nivel=${nivelActual}&offer=${tokenOferta}`;

        if (modoJuego === 'internet') {
            const textoWA = encodeURIComponent(`🎮 ¡Te reto a jugar! Abre este enlace para unirte a la partida:\n${urlInvitacion}`);
            const urlWhatsApp = 'https://' + 'wa.me/?text=' + textoWA;

            contenedor.innerHTML = `
                <p style="font-weight:bold; color:#38bdf8; margin-bottom:8px;">1️⃣ Envía la invitación a tu rival:</p>
                <a href="${urlWhatsApp}" target="_blank" class="btn-menu local">
                    📲 Enviar enlace por WhatsApp
                </a>
                <p style="font-weight:bold; color:#38bdf8; margin-top:16px; margin-bottom:6px;">2️⃣ Pega aquí el código de respuesta:</p>
                <textarea id="input-respuesta-wa" rows="3" placeholder="Pega aquí el código R|... que te devuelva tu rival"
                    style="width:100%; border-radius:10px; padding:10px; background:#0f172a; color:#4ade80; border:1px solid #334155; font-family:monospace; font-size:0.85em;"></textarea>
                <button type="button" onclick="conectarDesdeWhatsApp()" class="btn-menu">🚀 Conectar Partida</button>
            `;
            return;
        }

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

    window.peerConnection.onicecandidate = e => {
        if (!e.candidate) mostrarUIAnfitrion();
    };

    window.peerConnection.createOffer()
        .then(offer => window.peerConnection.setLocalDescription(offer))
        .then(() => {
            setTimeout(mostrarUIAnfitrion, 1500);
        })
        .catch(err => {
            if (contenedor) {
                contenedor.innerHTML = `<p style="color:#ef4444;">❌ Error al crear sala: ${err.message}</p>`;
            }
        });
}

function conectarDesdeWhatsApp() {
    const campo = document.getElementById('input-respuesta-wa');
    if (!campo) return;

    const texto = campo.value.trim();
    const resp = desempaquetarRespuestaLigera(texto);
    if (!resp) {
        alert("❌ Código no válido. Asegúrate de copiar todo el texto que empieza por R|");
        return;
    }

    window.peerConnection.setRemoteDescription(new RTCSessionDescription(resp))
        .catch(err => alert("❌ Error al enlazar con el rival: " + err.message));
}

// =========================================================
// 2. FLUJO DEL INVITADO (JUGADOR 2)
// =========================================================
function unirseAPartida() {
    const contenedor = document.getElementById('webrtc-flow');
    if (!contenedor) return;
    contenedor.innerHTML = `
        <p style="color:#cbd5e1; font-size:0.95em;">
            📱 <strong>En modo Local:</strong> Abre la cámara normal de tu móvil y apunta al QR de la pantalla del Anfitrión.<br><br>
            🌐 <strong>En modo Internet:</strong> Pulsa directamente el enlace que te hayan enviado por WhatsApp.
        </p>
    `;
}

function procesarOfertaDesdeURL(tokenOferta) {
    miTurno = false;
    setupWebRTC();

    window.peerConnection.ondatachannel = e => {
        window.dataChannel = e.channel;
        configurarCanalDatos();
    };

    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) {
        contenedor.innerHTML = `<p style="color:#38bdf8;">⏳ Conectando con la invitación...</p>`;
    }

    const oferta = desempaquetarSDP(tokenOferta);
    if (modoJuego !== 'internet' && oferta && oferta.sdp) {
        oferta.sdp = oferta.sdp.replace(/[a-zA-Z0-9-]+\.local/g, '172.20.10.1');
    }

    const lanzarRespuesta = () => {
        if (!window.peerConnection.localDescription || window.qrGenerado) return;
        window.qrGenerado = true;

        const datosRespuesta = empaquetarRespuestaLigera(window.peerConnection.localDescription);

        if (modoJuego === 'internet') {
            const textoResp = encodeURIComponent(datosRespuesta);
            const urlWhatsAppResp = 'https://' + 'wa.me/?text=' + textoResp;

            contenedor.innerHTML = `
                <p style="font-weight:bold; color:#4ade80;">✅ ¡Invitación aceptada! Envía este código al Anfitrión:</p>
                <a href="${urlWhatsAppResp}" target="_blank" class="btn-menu local">
                    📲 Enviar respuesta por WhatsApp
                </a>
                <p style="font-size:0.8em; color:#94a3b8; margin-top:10px;">O pulsa encima para copiarlo:</p>
                <textarea readonly rows="3" onclick="this.select(); document.execCommand('copy');"
                    style="width:100%; border-radius:10px; padding:8px; background:#0f172a; color:#38bdf8; border:1px solid #334155; font-family:monospace; font-size:0.8em;">${datosRespuesta}</textarea>
            `;
            return;
        }

        contenedor.innerHTML = `
            <p style="text-align:center; font-weight:bold; color:#059669;">
                ¡Listo! Hazle una foto a este QR ligero desde el Anfitrión:
            </p>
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

    window.peerConnection.onicecandidate = e => {
        if (!e.candidate) lanzarRespuesta();
    };

    window.peerConnection.setRemoteDescription(new RTCSessionDescription(oferta))
        .then(() => window.peerConnection.createAnswer())
        .then(ans => window.peerConnection.setLocalDescription(ans))
        .then(() => {
            setTimeout(lanzarRespuesta, 1500);
        })
        .catch(err => {
            if (contenedor) {
                contenedor.innerHTML = `<p style="color:#ef4444;">❌ Error al procesar invitación: ${err.message}</p>`;
            }
        });
}
