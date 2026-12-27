/* =========================================================
   CONEXIÓN MODO INTERNET (100% PEERJS PURO + LOBBY EN VIVO)
   ========================================================= */

let peerJSInstancia = null;
let connPeerJS = null;
let peerLobbyHost = null;

const PREFIJO_SALA_PEER = 'jassorianoleeng-sala-';
const ID_LOBBY_MAESTRO = 'jassorianoleeng-lobby-recepcion-v1';
const salasEnMemoriaLobby = new Map();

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

    connPeerJS.on('open', () => {
        const netPanel = document.getElementById('network-panel');
        if (netPanel) netPanel.style.display = 'none';

        if (typeof mostrarPantallaDiagnostico === 'function') {
            mostrarPantallaDiagnostico();
        } else if (typeof iniciarPartidaJuego === 'function') {
            iniciarPartidaJuego();
        }
    });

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

// Intenta alojar la recepción pública del lobby si está libre (sin bloqueos CORS)
function asegurarRecepcionLobby(alEstarLista) {
    if (peerLobbyHost && !peerLobbyHost.destroyed) {
        if (alEstarLista) alEstarLista();
        return;
    }

    const tempPeer = new Peer(ID_LOBBY_MAESTRO);
    tempPeer.on('open', () => {
        // Este dispositivo actúa como tablón de anuncios en segundo plano
        peerLobbyHost = tempPeer;
        peerLobbyHost.on('connection', (conn) => {
            conn.on('data', (msg) => {
                if (msg && msg.tipo === 'registrar_sala') {
                    salasEnMemoriaLobby.set(msg.codigo, {
                        codigo: msg.codigo,
                        anfitrion: msg.anfitrion,
                        hora: Date.now()
                    });
                } else if (msg && msg.tipo === 'pedir_salas') {
                    const ahora = Date.now();
                    const activas = [];
                    salasEnMemoriaLobby.forEach((v, k) => {
                        if (ahora - v.hora < 300000) activas.push(v);
                        else salasEnMemoriaLobby.delete(k);
                    });
                    conn.send({ tipo: 'lista_salas', salas: activas });
                }
            });
        });
        if (alEstarLista) alEstarLista();
    });

    tempPeer.on('error', () => {
        // Ya existe otro dispositivo alojando la recepción; perfecto
        tempPeer.destroy();
        if (alEstarLista) alEstarLista();
    });
}

// 1. ANFITRIÓN: Abre su sala en PeerJS y la anuncia en la recepción
function crearOfertaInternet() {
    miTurno = true;
    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) contenedor.innerHTML = `<p style="color:#38bdf8;">⏳ Abriendo sala en PeerJS...</p>`;

    if (peerJSInstancia) peerJSInstancia.destroy();

    const codigoSala = Math.floor(1000 + Math.random() * 9000).toString();
    const nombreAnfitrion = (document.getElementById('input-nombre-jugador')?.value || '').trim() || 'Jugador 1';
    const idCompleto = PREFIJO_SALA_PEER + codigoSala;

    peerJSInstancia = new Peer(idCompleto);

    peerJSInstancia.on('open', () => {
        contenedor.innerHTML = `
            <p style="color:#4ade80; font-weight:bold;">✅ ¡Sala abierta en Internet!</p>
            <p style="color:#cbd5e1; font-size:0.9em;">Tu amigo puede pulsar <strong>"2. Unirse a Sala"</strong> o escribir el código:</p>
            <div style="font-size:2.4em; font-weight:900; letter-spacing:8px; color:#38bdf8; background:#0f172a; border:2px dashed #334155; border-radius:14px; padding:12px; margin:10px 0;">
                ${codigoSala}
            </div>
            <p id="estado-sala-net" style="color:#38bdf8; font-size:0.9em;">⏳ Esperando rival sin salir de esta pantalla...</p>
        `;

        // Registramos la sala en la recepción PeerJS
        asegurarRecepcionLobby(() => {
            if (peerLobbyHost) {
                salasEnMemoriaLobby.set(codigoSala, { codigo: codigoSala, anfitrion: nombreAnfitrion, hora: Date.now() });
            } else {
                const connReg = peerJSInstancia.connect(ID_LOBBY_MAESTRO);
                connReg.on('open', () => {
                    connReg.send({ tipo: 'registrar_sala', codigo: codigoSala, anfitrion: nombreAnfitrion });
                    setTimeout(() => connReg.close(), 1000);
                });
            }
        });
    });

    peerJSInstancia.on('connection', (conexionEntrante) => {
        const estadoEl = document.getElementById('estado-sala-net');
        if (estadoEl) estadoEl.innerText = "✅ ¡Rival conectado! Abriendo diagnóstico...";
        enlazarCanalPeerJS(conexionEntrante);
    });

    peerJSInstancia.on('error', (err) => {
        contenedor.innerHTML = `<p style="color:#f87171;">❌ Error de red: ${err.type}</p>`;
    });
}

// 2. INVITADO: Consulta las salas activas a través de PeerJS y permite entrar con 1 toque
function unirseSalaInternetInvitado() {
    const contenedor = document.getElementById('webrtc-flow');
    if (!contenedor) return;

    contenedor.innerHTML = `
        <p style="color:#38bdf8; font-weight:bold;">🔍 Buscando partidas abiertas...</p>
        <div id="lista-salas-activas" style="margin:10px 0;">
            <p style="color:#94a3b8; font-size:0.85em;">Consultando red PeerJS...</p>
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

    if (peerJSInstancia) peerJSInstancia.destroy();
    peerJSInstancia = new Peer();

    peerJSInstancia.on('open', () => {
        const connConsulta = peerJSInstancia.connect(ID_LOBBY_MAESTRO);
        const timeoutConsulta = setTimeout(() => {
            const listaDiv = document.getElementById('lista-salas-activas');
            if (listaDiv && listaDiv.innerText.includes('Consultando')) {
                listaDiv.innerHTML = `<p style="color:#94a3b8; font-size:0.85em;">Escribe abajo los 4 dígitos de tu amigo.</p>`;
            }
        }, 2500);

        connConsulta.on('open', () => {
            connConsulta.send({ tipo: 'pedir_salas' });
        });

        connConsulta.on('data', (resp) => {
            clearTimeout(timeoutConsulta);
            const listaDiv = document.getElementById('lista-salas-activas');
            if (!listaDiv) return;

            if (resp && resp.tipo === 'lista_salas' && resp.salas.length > 0) {
                let html = '';
                resp.salas.forEach(s => {
                    html += `
                        <button type="button" onclick="conectarConPeerJS('${s.codigo}')" class="btn-menu local" style="margin-bottom:8px;">
                            🟢 Unirse a ${s.anfitrion} (Sala #${s.codigo})
                        </button>
                    `;
                });
                html += `<button type="button" onclick="unirseSalaInternetInvitado()" class="btn-menu secundario" style="padding:6px 12px; font-size:0.8em;">🔄 Actualizar</button>`;
                listaDiv.innerHTML = html;
            } else {
                listaDiv.innerHTML = `<p style="color:#94a3b8; font-size:0.85em;">No hay salas abiertas ahora mismo.</p>`;
            }
            setTimeout(() => connConsulta.close(), 500);
        });
    });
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

    const conectarAlAnfitrion = () => {
        const conexion = peerJSInstancia.connect(PREFIJO_SALA_PEER + codigo, { reliable: true });
        enlazarCanalPeerJS(conexion);
    };

    if (peerJSInstancia && peerJSInstancia.open) {
        conectarAlAnfitrion();
    } else {
        if (peerJSInstancia) peerJSInstancia.destroy();
        peerJSInstancia = new Peer();
        peerJSInstancia.on('open', conectarAlAnfitrion);
    }

    peerJSInstancia.on('error', (err) => {
        if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ No se encontró la sala #${codigo} (${err.type}).</span>`;
    });
}
