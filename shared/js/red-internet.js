/* =========================================================
   CONEXIÓN MODO INTERNET (PEERJS EN LA NUBE + LOBBY EN VIVO)
   ========================================================= */

let peerJSInstancia = null;
let connPeerJS = null;
const PREFIJO_SALA_PEER = 'jassorianoleeng-sala-';
const CANAL_ANUNCIO = 'https://' + 'ntfy.' + 'sh/jassorianoleeng_lobby_v3';

function enlazarCanalPeerJS(conexion) {
    connPeerJS = conexion;

    // Creamos un envoltorio compatible con dataChannel para que sala.js y los juegos funcionen igual
    window.dataChannel = {
        readyState: 'open',
        send: function (str) {
            if (connPeerJS && connPeerJS.open) {
                connPeerJS.send(str);
            }
        }
    };

    connPeerJS.on('open', () => {
        const netPanel = document.getElementById('network-panel');
        if (netPanel) netPanel.style.display = 'none';

        if (typeof iniciarPartidaJuego === 'function') {
            iniciarPartidaJuego();
        }
    });

    connPeerJS.on('data', (data) => {
        try {
            const msg = (typeof data === 'string') ? JSON.parse(data) : data;
            if (typeof procesarMensajeJuego === 'function') {
                procesarMensajeJuego(msg);
            }
        } catch (e) { }
    });

    connPeerJS.on('close', () => {
        alert("⚠️ Se ha perdido la conexión con el rival.");
    });
}

// 1. ANFITRIÓN: Abre una sala con ID único en PeerJS y la anuncia
function crearOfertaInternet() {
    miTurno = true;
    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) contenedor.innerHTML = `<p style="color:#38bdf8;">⏳ Conectando con servidor de salas...</p>`;

    if (peerJSInstancia) peerJSInstancia.destroy();

    const codigoSala = Math.floor(1000 + Math.random() * 9000).toString();
    const nombreAnfitrion = (document.getElementById('input-nombre-jugador')?.value || '').trim() || 'Jugador 1';
    const idCompleto = PREFIJO_SALA_PEER + codigoSala;

    peerJSInstancia = new Peer(idCompleto);

    peerJSInstancia.on('open', () => {
        contenedor.innerHTML = `
            <p style="color:#4ade80; font-weight:bold;">✅ ¡Sala abierta en Internet!</p>
            <p style="color:#cbd5e1; font-size:0.9em;">Tu amigo puede pulsar <strong>"2. Unirse a Sala"</strong> o poner el código:</p>
            <div style="font-size:2.4em; font-weight:900; letter-spacing:8px; color:#38bdf8; background:#0f172a; border:2px dashed #334155; border-radius:14px; padding:12px; margin:10px 0;">
                ${codigoSala}
            </div>
            <p id="estado-sala-net" style="color:#38bdf8; font-size:0.9em;">⏳ Esperando rival sin salir de esta pantalla...</p>
        `;

        // Anunciamos la sala para el Lobby en vivo
        fetch(CANAL_ANUNCIO, {
            method: 'POST',
            body: JSON.stringify({ codigo: codigoSala, anfitrion: nombreAnfitrion, hora: Date.now() })
        }).catch(() => { });
    });

    peerJSInstancia.on('connection', (conexionEntrante) => {
        const estadoEl = document.getElementById('estado-sala-net');
        if (estadoEl) estadoEl.innerText = "✅ ¡Rival conectado! Abriendo juegos...";
        enlazarCanalPeerJS(conexionEntrante);
    });

    peerJSInstancia.on('error', (err) => {
        contenedor.innerHTML = `<p style="color:#f87171;">❌ Error de red: ${err.type}</p>`;
    });
}

// 2. INVITADO: Muestra salas recientes + campo directo de 4 dígitos
async function unirseSalaInternetInvitado() {
    const contenedor = document.getElementById('webrtc-flow');
    if (!contenedor) return;

    contenedor.innerHTML = `
        <p style="color:#38bdf8; font-weight:bold;">🔍 Salas activas ahora mismo:</p>
        <div id="lista-salas-activas" style="margin:10px 0;">
            <p style="color:#94a3b8; font-size:0.85em;">Buscando...</p>
        </div>
        <hr style="border-color:#334155; margin:12px 0;">
        <p style="color:#cbd5e1; font-size:0.9em;">O escribe el código de 4 dígitos del Anfitrión:</p>
        <div style="display:flex; gap:8px; justify-content:center; margin-top:8px;">
            <input type="tel" id="input-codigo-sala" maxlength="4" placeholder="0000"
                style="width:130px; text-align:center; font-size:1.6em; font-weight:bold; letter-spacing:4px; border-radius:10px; padding:8px; background:#0f172a; color:#4ade80; border:1px solid #38bdf8;">
            <button type="button" onclick="conectarConPeerJS()" class="btn-menu local" style="width:auto; margin:0; padding:10px 18px;">Entrar</button>
        </div>
        <p id="estado-join-net" style="font-size:0.9em; margin-top:10px;"></p>
    `;

    try {
        const resp = await fetch(`${CANAL_ANUNCIO}/json?poll=1&since=5m`);
        const lineas = (await resp.text()).trim().split('\n').filter(Boolean);
        const salas = new Map();

        for (const linea of lineas) {
            try {
                const obj = JSON.parse(linea);
                if (obj.message) {
                    const info = JSON.parse(obj.message);
                    if (info.codigo) salas.set(info.codigo, info);
                }
            } catch (e) { }
        }

        const listaDiv = document.getElementById('lista-salas-activas');
        if (salas.size === 0) {
            listaDiv.innerHTML = `<p style="color:#94a3b8; font-size:0.85em;">Escribe abajo los 4 dígitos de tu amigo.</p>`;
            return;
        }

        let html = '';
        salas.forEach(s => {
            html += `
                <button type="button" onclick="conectarConPeerJS('${s.codigo}')" class="btn-menu local" style="margin-bottom:8px;">
                    🟢 Unirse a ${s.anfitrion} (Sala #${s.codigo})
                </button>
            `;
        });
        listaDiv.innerHTML = html;
    } catch (e) {
        document.getElementById('lista-salas-activas').innerHTML = '';
    }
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
    peerJSInstancia = new Peer();

    peerJSInstancia.on('open', () => {
        const conexion = peerJSInstancia.connect(PREFIJO_SALA_PEER + codigo, { reliable: true });
        enlazarCanalPeerJS(conexion);
    });

    peerJSInstancia.on('error', (err) => {
        if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ No se encontró la sala #${codigo} (${err.type}).</span>`;
    });
}
