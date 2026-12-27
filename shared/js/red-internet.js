/* =========================================================
   CONEXIÓN MODO INTERNET (LOBBY EN VIVO POR WEBSOCKET P2P)
   ========================================================= */

const URL_TRACKER_WS = 'wss://' + 'tracker.openwebtorrent.' + 'com';
// Hash fijo de 20 bytes (40 hex) para agrupar todas las salas de tu app en el tracker
const INFO_HASH_LOBBY = '4a6173736f7269616e6f4c65656e6747616d6573';
const MI_PEER_ID = '-JG0001-' + Math.random().toString(36).substring(2, 14).padEnd(12, '0');

let wsLobby = null;
const salasDetectadas = new Map();

function conectarTracker(alAbrir) {
    if (wsLobby && wsLobby.readyState === WebSocket.OPEN) {
        alAbrir();
        return;
    }
    if (wsLobby) wsLobby.close();

    wsLobby = new WebSocket(URL_TRACKER_WS);
    wsLobby.onopen = alAbrir;
    wsLobby.onmessage = async (event) => {
        try {
            const msg = JSON.parse(event.data);

            // 1. Si somos INVITADO y recibimos una oferta de un anfitrión en el lobby
            if (msg.offer && msg.offer.sdp && msg.peer_id !== MI_PEER_ID) {
                // Guardamos la sala en la lista del lobby
                let nombreHost = 'Jugador';
                let codigoSala = msg.peer_id.slice(-4).toUpperCase();
                if (msg.offer.sdp.includes('a=x-sala:')) {
                    const meta = msg.offer.sdp.split('a=x-sala:')[1].split('\r\n')[0];
                    const [cod, nom] = meta.split('|');
                    if (cod) codigoSala = cod;
                    if (nom) nombreHost = nom;
                }

                salasDetectadas.set(msg.offer_id, {
                    offerId: msg.offer_id,
                    peerId: msg.peer_id,
                    codigo: codigoSala,
                    anfitrion: nombreHost,
                    offer: msg.offer,
                    hora: Date.now()
                });

                if (document.getElementById('lista-salas-activas')) {
                    renderizarListaSalasWS();
                }
            }

            // 2. Si somos ANFITRIÓN y el invitado nos devuelve su respuesta (answer)
            if (msg.answer && msg.offer_id === window.miOfferId && window.peerConnection) {
                const estadoEl = document.getElementById('estado-sala-net');
                if (estadoEl) estadoEl.innerText = "✅ ¡Rival conectado! Enlazando...";
                await window.peerConnection.setRemoteDescription(new RTCSessionDescription(msg.answer));
            }
        } catch (e) { }
    };
}

// 1. ANFITRIÓN: Crea la sala y la anuncia en tiempo real por WebSocket
function crearOfertaInternet() {
    miTurno = true;
    setupWebRTC();

    window.dataChannel = window.peerConnection.createDataChannel("juego-p2p");
    configurarCanalDatos();

    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) contenedor.innerHTML = `<p style="color:#38bdf8;">⏳ Conectando al servidor de salas...</p>`;

    const publicarEnTracker = () => {
        if (!window.peerConnection.localDescription || window.qrGenerado) return;
        window.qrGenerado = true;

        const codigoSala = Math.floor(1000 + Math.random() * 9000).toString();
        const nombreAnfitrion = (document.getElementById('input-nombre-jugador')?.value || '').trim() || 'Jugador 1';
        window.miOfferId = 'sala-' + codigoSala + '-' + Date.now();

        // Incrustamos el código y nombre del anfitrión en una línea benigna del SDP
        const sdpConMeta = window.peerConnection.localDescription.sdp + `a=x-sala:${codigoSala}|${nombreAnfitrion}\r\n`;
        const ofertaConMeta = { type: 'offer', sdp: sdpConMeta };

        contenedor.innerHTML = `
            <p style="color:#4ade80; font-weight:bold;">✅ ¡Sala abierta en vivo!</p>
            <p style="color:#cbd5e1; font-size:0.9em;">Tu amigo ya puede verte pulsando <strong>"2. Unirse a Sala"</strong>:</p>
            <div style="font-size:2.4em; font-weight:900; letter-spacing:8px; color:#38bdf8; background:#0f172a; border:2px dashed #334155; border-radius:14px; padding:12px; margin:10px 0;">
                ${codigoSala}
            </div>
            <p id="estado-sala-net" style="color:#38bdf8; font-size:0.9em;">⏳ Esperando rival sin salir de esta pantalla...</p>
        `;

        const enviarAnuncio = () => {
            if (!window.peerConnection || window.peerConnection.connectionState === 'connected') return;
            conectarTracker(() => {
                wsLobby.send(JSON.stringify({
                    action: 'announce',
                    info_hash: INFO_HASH_LOBBY,
                    peer_id: MI_PEER_ID,
                    numwant: 10,
                    uploaded: 0,
                    downloaded: 0,
                    left: 1,
                    offers: [{
                        offer_id: window.miOfferId,
                        offer: ofertaConMeta
                    }]
                }));
            });
        };

        enviarAnuncio();
        // Re-anunciamos cada 5 segundos por si el invitado entra un poco más tarde
        window.intervaloAnuncio = setInterval(() => {
            if (!window.peerConnection || window.peerConnection.connectionState === 'connected') {
                clearInterval(window.intervaloAnuncio);
                return;
            }
            enviarAnuncio();
        }, 5000);
    };

    window.peerConnection.onicecandidate = e => { if (!e.candidate) publicarEnTracker(); };
    window.peerConnection.createOffer()
        .then(offer => window.peerConnection.setLocalDescription(offer))
        .then(() => setTimeout(publicarEnTracker, 1500));
}

// 2. INVITADO: Escucha en tiempo real las salas abiertas
function unirseSalaInternetInvitado() {
    const contenedor = document.getElementById('webrtc-flow');
    if (!contenedor) return;

    contenedor.innerHTML = `
        <p style="color:#38bdf8; font-weight:bold;">🔍 Buscando salas activas en vivo...</p>
        <div id="lista-salas-activas" style="margin:10px 0;">
            <p style="color:#94a3b8; font-size:0.9em;">Escuchando red (tarda 2-5 segundos)...</p>
        </div>
        <p id="estado-join-net" style="font-size:0.9em; margin-top:8px;"></p>
    `;

    conectarTracker(() => {
        wsLobby.send(JSON.stringify({
            action: 'announce',
            info_hash: INFO_HASH_LOBBY,
            peer_id: MI_PEER_ID,
            numwant: 10,
            uploaded: 0,
            downloaded: 0,
            left: 1
        }));
    });
}

function renderizarListaSalasWS() {
    const listaDiv = document.getElementById('lista-salas-activas');
    if (!listaDiv) return;

    const ahora = Date.now();
    let html = '';
    salasDetectadas.forEach((sala, key) => {
        if (ahora - sala.hora < 60000) {
            html += `
                <button type="button" onclick="aceptarSalaWS('${key}')" class="btn-menu local" style="margin-bottom:8px;">
                    🟢 Unirse a ${sala.anfitrion} (Sala #${sala.codigo})
                </button>
            `;
        }
    });

    listaDiv.innerHTML = html || `<p style="color:#94a3b8; font-size:0.9em;">Esperando que el anfitrión cree la sala...</p>`;
}

async function aceptarSalaWS(offerId) {
    const sala = salasDetectadas.get(offerId);
    const estado = document.getElementById('estado-join-net');
    if (!sala) return;

    if (estado) estado.innerHTML = `<span style="color:#38bdf8;">⏳ Enlazando con ${sala.anfitrion}...</span>`;

    miTurno = false;
    setupWebRTC();

    window.peerConnection.ondatachannel = e => {
        window.dataChannel = e.channel;
        configurarCanalDatos();
    };

    // Limpiamos la línea custom antes de pasar el SDP a WebRTC
    const sdpLimpio = sala.offer.sdp.replace(/a=x-sala:.*\r\n/g, '');
    await window.peerConnection.setRemoteDescription(new RTCSessionDescription({ type: 'offer', sdp: sdpLimpio }));
    const answer = await window.peerConnection.createAnswer();
    await window.peerConnection.setLocalDescription(answer);

    setTimeout(() => {
        conectarTracker(() => {
            wsLobby.send(JSON.stringify({
                action: 'announce',
                info_hash: INFO_HASH_LOBBY,
                peer_id: MI_PEER_ID,
                to_peer_id: sala.peerId,
                offer_id: sala.offerId,
                answer: window.peerConnection.localDescription
            }));
            if (estado) estado.innerHTML = `<span style="color:#4ade80;">✅ ¡Conectado! Entrando a la sala...</span>`;
        });
    }, 1200);
}
