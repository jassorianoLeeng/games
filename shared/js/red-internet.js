/* =========================================================
   CONEXIÓN MODO INTERNET (LOBBY EN VIVO + SALA 4 DÍGITOS)
   ========================================================= */

// Almacén clave-valor público sin registro y con soporte CORS total
const URL_KV_BASE = 'https://' + 'kvdb.' + 'io/A9x7kP2mQ8vL4nR1wZ5y/';
const CLAVE_LOBBY = 'jassorianoleeng_lobby_salas';

// 1. ANFITRIÓN: Crea la sala y la registra en el Lobby
function crearOfertaInternet() {
    miTurno = true;
    setupWebRTC();

    window.dataChannel = window.peerConnection.createDataChannel("juego-p2p");
    configurarCanalDatos();

    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) contenedor.innerHTML = `<p style="color:#38bdf8;">⏳ Creando sala pública...</p>`;

    const publicarSala = async () => {
        if (!window.peerConnection.localDescription || window.qrGenerado) return;
        window.qrGenerado = true;

        const codigoSala = Math.floor(1000 + Math.random() * 9000).toString();
        const claveSala = `jassorianoleeng_sala_${codigoSala}`;
        const nombreAnfitrion = (document.getElementById('input-nombre-jugador')?.value || '').trim() || 'Jugador 1';

        contenedor.innerHTML = `
            <p style="color:#4ade80; font-weight:bold;">✅ ¡Sala visible en el Lobby!</p>
            <p style="color:#cbd5e1; font-size:0.9em;">Tu amigo ya puede verte en <strong>"2. Unirse a Sala"</strong> o entrar con el código:</p>
            <div style="font-size:2.4em; font-weight:900; letter-spacing:8px; color:#38bdf8; background:#0f172a; border:2px dashed #334155; border-radius:14px; padding:12px; margin:10px 0;">
                ${codigoSala}
            </div>
            <p id="estado-sala-net" style="color:#38bdf8; font-size:0.9em;">⏳ Esperando rival sin salir de esta pantalla...</p>
        `;

        // 1. Guardamos la oferta del anfitrión en su clave de sala
        await fetch(URL_KV_BASE + claveSala, {
            method: 'POST',
            body: JSON.stringify({ host: window.peerConnection.localDescription, guest: null })
        });

        // 2. Leemos el lobby actual, añadimos esta sala y guardamos
        let listaSalas = [];
        try {
            const resLobby = await fetch(URL_KV_BASE + CLAVE_LOBBY + '?t=' + Date.now());
            if (resLobby.ok) {
                listaSalas = await resLobby.json();
            }
        } catch (e) { }

        // Filtramos salas viejas de más de 5 minutos
        const ahora = Date.now();
        listaSalas = Array.isArray(listaSalas)
            ? listaSalas.filter(s => (ahora - s.hora) < 300000 && s.codigo !== codigoSala)
            : [];

        listaSalas.push({
            codigo: codigoSala,
            anfitrion: nombreAnfitrion,
            hora: ahora
        });

        await fetch(URL_KV_BASE + CLAVE_LOBBY, {
            method: 'POST',
            body: JSON.stringify(listaSalas)
        });

        // 3. Comprobamos cada 1.5 segundos si el invitado ya escribió su respuesta
        const intervaloEspera = setInterval(async () => {
            if (!window.peerConnection || window.peerConnection.connectionState === 'connected') {
                clearInterval(intervaloEspera);
                return;
            }
            try {
                const resSala = await fetch(URL_KV_BASE + claveSala + '?t=' + Date.now());
                if (resSala.ok) {
                    const datos = await resSala.json();
                    if (datos && datos.guest) {
                        clearInterval(intervaloEspera);
                        const estadoEl = document.getElementById('estado-sala-net');
                        if (estadoEl) estadoEl.innerText = "✅ ¡Rival conectado! Entrando...";
                        await window.peerConnection.setRemoteDescription(new RTCSessionDescription(datos.guest));
                    }
                }
            } catch (e) { }
        }, 1500);
    };

    window.peerConnection.onicecandidate = e => { if (!e.candidate) publicarSala(); };
    window.peerConnection.createOffer()
        .then(offer => window.peerConnection.setLocalDescription(offer))
        .then(() => setTimeout(publicarSala, 1500));
}

// 2. INVITADO: Lee el Lobby y muestra botones directos para unirse
async function unirseSalaInternetInvitado() {
    const contenedor = document.getElementById('webrtc-flow');
    if (!contenedor) return;

    contenedor.innerHTML = `
        <p style="color:#38bdf8; font-weight:bold;">🔍 Buscando partidas abiertas...</p>
        <div id="lista-salas-activas" style="margin:10px 0;"></div>
        <hr style="border-color:#334155; margin:14px 0;">
        <p style="color:#94a3b8; font-size:0.85em;">O escribe el código de 4 dígitos:</p>
        <div style="display:flex; gap:8px; justify-content:center; margin-top:6px;">
            <input type="tel" id="input-codigo-sala" maxlength="4" placeholder="0000"
                style="width:120px; text-align:center; font-size:1.4em; font-weight:bold; letter-spacing:4px; border-radius:10px; padding:8px; background:#0f172a; color:#4ade80; border:1px solid #334155;">
            <button type="button" onclick="conectarConCodigo4Digitos()" class="btn-menu" style="width:auto; margin:0; padding:10px 16px;">Entrar</button>
        </div>
        <p id="estado-join-net" style="font-size:0.9em; margin-top:8px;"></p>
    `;

    try {
        const resp = await fetch(URL_KV_BASE + CLAVE_LOBBY + '?t=' + Date.now());
        let listaSalas = resp.ok ? await resp.json() : [];

        const ahora = Date.now();
        listaSalas = Array.isArray(listaSalas)
            ? listaSalas.filter(s => (ahora - s.hora) < 300000)
            : [];

        const listaDiv = document.getElementById('lista-salas-activas');
        if (listaSalas.length === 0) {
            listaDiv.innerHTML = `
                <p style="color:#94a3b8; font-size:0.9em;">No hay salas abiertas ahora mismo.</p>
                <button type="button" onclick="unirseSalaInternetInvitado()" class="btn-menu secundario" style="padding:8px 14px; font-size:0.85em;">🔄 Actualizar lista</button>
            `;
            return;
        }

        let htmlBotones = '';
        listaSalas.forEach(sala => {
            htmlBotones += `
                <button type="button" onclick="conectarConCodigo4Digitos('${sala.codigo}')" class="btn-menu local" style="margin-bottom:8px;">
                    🟢 Unirse a ${sala.anfitrion} (Sala #${sala.codigo})
                </button>
            `;
        });
        htmlBotones += `<button type="button" onclick="unirseSalaInternetInvitado()" class="btn-menu secundario" style="padding:6px 12px; font-size:0.8em;">🔄 Refrescar</button>`;
        listaDiv.innerHTML = htmlBotones;

    } catch (e) {
        document.getElementById('lista-salas-activas').innerHTML = `<p style="color:#f87171;">Error al consultar el lobby.</p>`;
    }
}

async function conectarConCodigo4Digitos(codigoDirecto = null) {
    const codigo = codigoDirecto || (document.getElementById('input-codigo-sala')?.value || '').trim();
    const estado = document.getElementById('estado-join-net');
    if (codigo.length !== 4) {
        if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ El código debe tener 4 números.</span>`;
        return;
    }

    const claveSala = `jassorianoleeng_sala_${codigo}`;
    if (estado) estado.innerHTML = `<span style="color:#38bdf8;">⏳ Conectando a la sala #${codigo}...</span>`;

    try {
        const resp = await fetch(URL_KV_BASE + claveSala + '?t=' + Date.now());
        if (!resp.ok) {
            if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ No se encontró la sala #${codigo}.</span>`;
            return;
        }

        const datosSala = await resp.json();
        if (!datosSala || !datosSala.host) {
            if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ La sala #${codigo} ya no está disponible.</span>`;
            return;
        }

        miTurno = false;
        setupWebRTC();

        window.peerConnection.ondatachannel = e => {
            window.dataChannel = e.channel;
            configurarCanalDatos();
        };

        await window.peerConnection.setRemoteDescription(new RTCSessionDescription(datosSala.host));
        const answer = await window.peerConnection.createAnswer();
        await window.peerConnection.setLocalDescription(answer);

        setTimeout(async () => {
            await fetch(URL_KV_BASE + claveSala, {
                method: 'POST',
                body: JSON.stringify({
                    host: datosSala.host,
                    guest: window.peerConnection.localDescription
                })
            });
            if (estado) estado.innerHTML = `<span style="color:#4ade80;">✅ Respuesta enviada. Entrando...</span>`;
        }, 1200);
    } catch (err) {
        if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ Error de red: ${err.message}</span>`;
    }
}
