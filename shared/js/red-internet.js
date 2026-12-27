/* =========================================================
   CONEXIÓN MODO INTERNET (LOBBY EN VIVO + SALA 4 DÍGITOS)
   ========================================================= */

const URL_BUZON_NET = 'https://' + 'ntfy.' + 'sh/';
const CANAL_LOBBY_GLOBAL = 'jassorianoleeng-lobby-salas-activas';

// 1. ANFITRIÓN: Crea la sala y la publica en el tablón público
function crearOfertaInternet() {
    miTurno = true;
    setupWebRTC();

    window.dataChannel = window.peerConnection.createDataChannel("juego-p2p");
    configurarCanalDatos();

    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) contenedor.innerHTML = `<p style="color:#38bdf8;">⏳ Creando sala pública...</p>`;

    const publicarSala = () => {
        if (!window.peerConnection.localDescription || window.qrGenerado) return;
        window.qrGenerado = true;

        const codigoSala = Math.floor(1000 + Math.random() * 9000).toString();
        const canal = `jassorianoleeng-sala-${codigoSala}`;
        const nombreAnfitrion = (document.getElementById('input-nombre-jugador')?.value || '').trim() || 'Jugador 1';

        contenedor.innerHTML = `
            <p style="color:#4ade80; font-weight:bold;">✅ ¡Sala visible en el Lobby!</p>
            <p style="color:#cbd5e1; font-size:0.9em;">Tu amigo ya puede verte en <strong>"2. Unirse a Sala"</strong> o entrar con el código:</p>
            <div style="font-size:2.4em; font-weight:900; letter-spacing:8px; color:#38bdf8; background:#0f172a; border:2px dashed #334155; border-radius:14px; padding:12px; margin:10px 0;">
                ${codigoSala}
            </div>
            <p id="estado-sala-net" style="color:#38bdf8; font-size:0.9em;">⏳ Esperando rival sin salir de esta pantalla...</p>
        `;

        // Guardamos la oferta en el canal privado de la sala
        fetch(URL_BUZON_NET + canal, {
            method: 'POST',
            body: JSON.stringify({ rol: 'host', sdp: window.peerConnection.localDescription })
        });

        // Anunciamos la sala en el tablón público para que el invitado la vea sin escribir nada
        fetch(URL_BUZON_NET + CANAL_LOBBY_GLOBAL, {
            method: 'POST',
            body: JSON.stringify({
                tipo: 'sala_abierta',
                codigo: codigoSala,
                anfitrion: nombreAnfitrion,
                hora: Date.now()
            })
        });

        // Escuchamos la respuesta del invitado
        const eventoSource = new EventSource(URL_BUZON_NET + canal + '/sse');
        eventoSource.onmessage = (event) => {
            try {
                const wrapper = JSON.parse(event.data);
                if (!wrapper.message) return;
                const datos = JSON.parse(wrapper.message);

                if (datos.rol === 'guest' && datos.sdp) {
                    eventoSource.close();
                    const estadoEl = document.getElementById('estado-sala-net');
                    if (estadoEl) estadoEl.innerText = "✅ ¡Rival conectado! Entrando...";
                    window.peerConnection.setRemoteDescription(new RTCSessionDescription(datos.sdp));
                }
            } catch (e) { }
        };
    };

    window.peerConnection.onicecandidate = e => { if (!e.candidate) publicarSala(); };
    window.peerConnection.createOffer()
        .then(offer => window.peerConnection.setLocalDescription(offer))
        .then(() => setTimeout(publicarSala, 1500));
}

// 2. INVITADO: Muestra automáticamente las salas abiertas en los últimos 3 minutos
async function unirseSalaInternetInvitado() {
    const contenedor = document.getElementById('webrtc-flow');
    if (!contenedor) return;

    contenedor.innerHTML = `
        <p style="color:#38bdf8; font-weight:bold;">🔍 Buscando partidas abiertas...</p>
        <div id="lista-salas-activas" style="margin:10px 0;"></div>
        <hr style="border-color:#334155; margin:14px 0;">
        <p style="color:#94a3b8; font-size:0.85em;">O escribe un código de 4 dígitos:</p>
        <div style="display:flex; gap:8px; justify-content:center; margin-top:6px;">
            <input type="tel" id="input-codigo-sala" maxlength="4" placeholder="0000"
                style="width:120px; text-align:center; font-size:1.4em; font-weight:bold; letter-spacing:4px; border-radius:10px; padding:8px; background:#0f172a; color:#4ade80; border:1px solid #334155;">
            <button type="button" onclick="conectarConCodigo4Digitos()" class="btn-menu" style="width:auto; margin:0; padding:10px 16px;">Entrar</button>
        </div>
        <p id="estado-join-net" style="font-size:0.9em; margin-top:8px;"></p>
    `;

    try {
        const resp = await fetch(URL_BUZON_NET + CANAL_LOBBY_GLOBAL + '/json?poll=1&since=3m');
        const lineas = (await resp.text()).trim().split('\n').filter(Boolean);
        const salas = new Map();

        for (const linea of lineas) {
            const obj = JSON.parse(linea);
            if (obj.message) {
                const info = JSON.parse(obj.message);
                if (info.tipo === 'sala_abierta') {
                    salas.set(info.codigo, info);
                }
            }
        }

        const listaDiv = document.getElementById('lista-salas-activas');
        if (salas.size === 0) {
            listaDiv.innerHTML = `
                <p style="color:#94a3b8; font-size:0.9em;">No hay salas abiertas ahora mismo.</p>
                <button type="button" onclick="unirseSalaInternetInvitado()" class="btn-menu secundario" style="padding:8px 14px; font-size:0.85em;">🔄 Actualizar lista</button>
            `;
            return;
        }

        let htmlBotones = '';
        salas.forEach(sala => {
            htmlBotones += `
                <button type="button" onclick="conectarConCodigo4Digitos('${sala.codigo}')" class="btn-menu local" style="margin-bottom:8px;">
                    🟢 Unirse a ${sala.anfitrion} (Sala #${sala.codigo})
                </button>
            `;
        });
        htmlBotones += `<button type="button" onclick="unirseSalaInternetInvitado()" class="btn-menu secundario" style="padding:6px 12px; font-size:0.8em;">🔄 Refrescar</button>`;
        listaDiv.innerHTML = htmlBotones;

    } catch (e) {
        document.getElementById('lista-salas-activas').innerHTML = `<p style="color:#f87171;">Error al cargar salas.</p>`;
    }
}

async function conectarConCodigo4Digitos(codigoDirecto = null) {
    const codigo = codigoDirecto || (document.getElementById('input-codigo-sala')?.value || '').trim();
    const estado = document.getElementById('estado-join-net');
    if (codigo.length !== 4) {
        if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ El código debe tener 4 números.</span>`;
        return;
    }

    const canal = `jassorianoleeng-sala-${codigo}`;
    if (estado) estado.innerHTML = `<span style="color:#38bdf8;">⏳ Conectando a la sala #${codigo}...</span>`;

    try {
        const resp = await fetch(URL_BUZON_NET + canal + '/json?poll=1&since=5m');
        const lineas = (await resp.text()).trim().split('\n').filter(Boolean);

        let ofertaHost = null;
        for (const linea of lineas) {
            const obj = JSON.parse(linea);
            if (obj.message) {
                const payload = JSON.parse(obj.message);
                if (payload.rol === 'host') ofertaHost = payload.sdp;
            }
        }

        if (!ofertaHost) {
            if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ La sala #${codigo} ya caducó.</span>`;
            return;
        }

        miTurno = false;
        setupWebRTC();

        window.peerConnection.ondatachannel = e => {
            window.dataChannel = e.channel;
            configurarCanalDatos();
        };

        await window.peerConnection.setRemoteDescription(new RTCSessionDescription(ofertaHost));
        const answer = await window.peerConnection.createAnswer();
        await window.peerConnection.setLocalDescription(answer);

        setTimeout(() => {
            fetch(URL_BUZON_NET + canal, {
                method: 'POST',
                body: JSON.stringify({ rol: 'guest', sdp: window.peerConnection.localDescription })
            });
        }, 1200);
    } catch (err) {
        if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ Error de red: ${err.message}</span>`;
    }
}
