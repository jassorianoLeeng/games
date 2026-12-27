/* =========================================================
   CONEXIÓN MODO INTERNET (PEERJS CON STUN + LOBBY MQTT WS)
   ========================================================= */

let peerJSInstancia = null;
let connPeerJS = null;
let wsMQTT = null;

const PREFIJO_SALA_PEER = 'jassorianoleeng-sala-';
const TOPICO_LOBBY = 'jassorianoleeng/games/lobby/v1';
const URL_BROKER_WS = 'wss://' + 'broker.hivemq.' + 'com:8884/mqtt';
const salasEnVivo = new Map();

function obtenerConfigPeerJS() {
    const stun1 = 'stun:' + 'stun.l.' + 'google.com:19302';
    const stun2 = 'stun:' + 'stun1.l.' + 'google.com:19302';
    return {
        debug: 1,
        config: {
            iceServers: [
                { urls: stun1 },
                { urls: stun2 }
            ]
        }
    };
}

function enlazarCanalPeerJS(conexion) {
    connPeerJS = conexion;

    window.dataChannel = {
        readyState: 'open',
        send: function (str) {
            if (connPeerJS && connPeerJS.open) {
                connPeerJS.send(str);
            }
        }
    };

    const alAbrirCanal = () => {
        if (wsMQTT) wsMQTT.close();
        if (connPeerJS.peerConnection) {
            window.peerConnection = connPeerJS.peerConnection;
        }

        const netPanel = document.getElementById('network-panel');
        if (netPanel) netPanel.style.display = 'none';

        if (typeof mostrarPantallaDiagnostico === 'function') {
            mostrarPantallaDiagnostico();
        } else if (typeof iniciarPartidaJuego === 'function') {
            iniciarPartidaJuego();
        }
    };

    if (connPeerJS.open) {
        alAbrirCanal();
    } else {
        connPeerJS.on('open', alAbrirCanal);
    }

    connPeerJS.on('data', (data) => {
        try {
            const msg = (typeof data === 'string') ? JSON.parse(data) : data;
            if (msg.tipo === 'iniciar_20s' && typeof arrancarCuentaAtras20Segundos === 'function') {
                arrancarCuentaAtras20Segundos();
            } else if (typeof procesarMensajeJuego === 'function') {
                procesarMensajeJuego(msg);
            }
        } catch (e) { }
    });

    connPeerJS.on('close', () => {
        alert("⚠️ Se ha perdido la conexión con el rival.");
    });
}

function iniciarBusMQTT(alConectar, alRecibirMensaje) {
    if (wsMQTT) wsMQTT.close();
    wsMQTT = new WebSocket(URL_BROKER_WS, 'mqtt');
    wsMQTT.binaryType = 'arraybuffer';

    wsMQTT.onopen = () => {
        const clientId = 'jg_' + Math.random().toString(36).substring(2, 10);
        const payload = [0x00, 0x04, 77, 81, 84, 84, 0x04, 0x02, 0x00, 0x3C, 0x00, clientId.length, ...Array.from(clientId).map(c => c.charCodeAt(0))];
        wsMQTT.send(new Uint8Array([0x10, payload.length, ...payload]));
    };

    wsMQTT.onmessage = (ev) => {
        const bytes = new Uint8Array(ev.data);
        const tipoPaquete = bytes[0] >> 4;

        if (tipoPaquete === 2 && alConectar) {
            alConectar(wsMQTT);
        }
        if (tipoPaquete === 3 && alRecibirMensaje) {
            const texto = new TextDecoder().decode(bytes);
            const inicioJson = texto.indexOf('{');
            const finJson = texto.lastIndexOf('}');
            if (inicioJson !== -1 && finJson !== -1) {
                try {
                    alRecibirMensaje(JSON.parse(texto.substring(inicioJson, finJson + 1)));
                } catch (e) { }
            }
        }
    };
}

function publicarMQTT(ws, topico, objetoJson) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const msgStr = JSON.stringify(objetoJson);
    const topBytes = new TextEncoder().encode(topico);
    const msgBytes = new TextEncoder().encode(msgStr);
    const remLen = 2 + topBytes.length + msgBytes.length;
    if (remLen > 127) return;
    const packet = new Uint8Array(2 + remLen);
    packet[0] = 0x30;
    packet[1] = remLen;
    packet[2] = 0x00;
    packet[3] = topBytes.length;
    packet.set(topBytes, 4);
    packet.set(msgBytes, 4 + topBytes.length);
    ws.send(packet);
}

function suscribirMQTT(ws, topico) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    const topBytes = new TextEncoder().encode(topico);
    const remLen = 2 + 2 + topBytes.length + 1;
    const packet = new Uint8Array(2 + remLen);
    packet[0] = 0x82;
    packet[1] = remLen;
    packet[2] = 0x00; packet[3] = 0x01;
    packet[4] = 0x00; packet[5] = topBytes.length;
    packet.set(topBytes, 6);
    packet[6 + topBytes.length] = 0x00;
    ws.send(packet);
}
// 1. ANFITRIÓN
function crearOfertaInternet() {
    miTurno = true;
    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) contenedor.innerHTML = `<p style="color:#38bdf8;">⏳ Abriendo sala en Internet...</p>`;

    if (peerJSInstancia) peerJSInstancia.destroy();

    const codigoSala = Math.floor(1000 + Math.random() * 9000).toString();
    const nombreAnfitrion = ((document.getElementById('input-nombre-jugador')?.value || '').trim() || 'Jugador 1').substring(0, 14);
    const idCompleto = PREFIJO_SALA_PEER + codigoSala;

    peerJSInstancia = new Peer(idCompleto, obtenerConfigPeerJS());

    peerJSInstancia.on('open', () => {
        contenedor.innerHTML = `
            <p style="color:#4ade80; font-weight:bold;">✅ ¡Sala abierta en el Lobby!</p>
            <p style="color:#cbd5e1; font-size:0.9em;">Tu amigo ya ve tu nombre en <strong>"2. Unirse a Sala"</strong> (Sala #${codigoSala}):</p>
            <div style="font-size:2.4em; font-weight:900; letter-spacing:8px; color:#38bdf8; background:#0f172a; border:2px dashed #334155; border-radius:14px; padding:12px; margin:10px 0;">
                ${codigoSala}
            </div>
            <p id="estado-sala-net" style="color:#38bdf8; font-size:0.9em;">⏳ Esperando rival sin salir de esta pantalla...</p>
        `;

        iniciarBusMQTT((ws) => {
            const anunciar = () => publicarMQTT(ws, TOPICO_LOBBY, { c: codigoSala, n: nombreAnfitrion });
            anunciar();
            window.intervaloLatidoSala = setInterval(() => {
                if (connPeerJS && connPeerJS.open) {
                    clearInterval(window.intervaloLatidoSala);
                    return;
                }
                anunciar();
            }, 2000);
        }, null);
    });

    peerJSInstancia.on('connection', (conexionEntrante) => {
        clearInterval(window.intervaloLatidoSala);
        const estadoEl = document.getElementById('estado-sala-net');
        if (estadoEl) estadoEl.innerText = "✅ ¡Rival conectado! Abriendo túnel de datos...";
        enlazarCanalPeerJS(conexionEntrante);
    });

    peerJSInstancia.on('error', (err) => {
        contenedor.innerHTML = `<p style="color:#f87171;">❌ Error de red: ${err.type}</p>`;
    });
}

// 2. INVITADO
function unirseSalaInternetInvitado() {
    const contenedor = document.getElementById('webrtc-flow');
    if (!contenedor) return;

    salasEnVivo.clear();
    contenedor.innerHTML = `
        <p style="color:#38bdf8; font-weight:bold;">🔍 Buscando salas abiertas en vivo...</p>
        <div id="lista-salas-activas" style="margin:10px 0;">
            <p style="color:#94a3b8; font-size:0.85em;">Escuchando salas activas (2 segundos)...</p>
        </div>
        <hr style="border-color:#334155; margin:12px 0;">
        <p style="color:#cbd5e1; font-size:0.9em;">O escribe el código de 4 dígitos:</p>
        <div style="display:flex; gap:8px; justify-content:center; margin-top:8px;">
            <input type="tel" id="input-codigo-sala" maxlength="4" placeholder="0000"
                style="width:130px; text-align:center; font-size:1.6em; font-weight:bold; letter-spacing:4px; border-radius:10px; padding:8px; background:#0f172a; color:#4ade80; border:1px solid #38bdf8;">
            <button type="button" onclick="conectarConPeerJS()" class="btn-menu local" style="width:auto; margin:0; padding:10px 18px;">Entrar</button>
        </div>
        <p id="estado-join-net" style="font-size:0.9em; margin-top:10px;"></p>
    `;

    iniciarBusMQTT(
        (ws) => suscribirMQTT(ws, TOPICO_LOBBY),
        (datos) => {
            if (datos && datos.c && datos.n) {
                salasEnVivo.set(datos.c, { codigo: datos.c, anfitrion: datos.n, hora: Date.now() });
                pintarBotonesSalasEnVivo();
            }
        }
    );
}

function pintarBotonesSalasEnVivo() {
    const listaDiv = document.getElementById('lista-salas-activas');
    if (!listaDiv) return;

    const ahora = Date.now();
    let html = '';
    salasEnVivo.forEach((s) => {
        if (ahora - s.hora < 15000) {
            html += `
                <button type="button" onclick="conectarConPeerJS('${s.codigo}')" class="btn-menu local" style="margin-bottom:8px;">
                    🟢 Unirse a ${s.anfitrion} (Sala #${s.codigo})
                </button>
            `;
        }
    });

    if (html) listaDiv.innerHTML = html;
}

function conectarConPeerJS(codigoDirecto = null) {
    const codigo = codigoDirecto || (document.getElementById('input-codigo-sala')?.value || '').trim();
    const estado = document.getElementById('estado-join-net');

    if (codigo.length !== 4) {
        if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ Escribe los 4 números de la sala.</span>`;
        return;
    }

    miTurno = false;
    if (estado) estado.innerHTML = `<span style="color:#38bdf8;">⏳ Conectando con la sala #${codigo}...</span>`;

    if (peerJSInstancia) peerJSInstancia.destroy();
    peerJSInstancia = new Peer(obtenerConfigPeerJS());

    peerJSInstancia.on('open', () => {
        const conexion = peerJSInstancia.connect(PREFIJO_SALA_PEER + codigo, {
            reliable: true,
            serialization: 'json'
        });
        enlazarCanalPeerJS(conexion);
    });

    peerJSInstancia.on('error', (err) => {
        if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ Error al conectar con #${codigo}: ${err.type}</span>`;
    });
}
