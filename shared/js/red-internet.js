/* =========================================================
   CONEXIÓN MODO INTERNET (LOBBY EN VIVO + SALA 4 DÍGITOS)
   ========================================================= */

// URL fija de almacenamiento en kvdb.io (bucket público compartido entre dispositivos)
const URL_KV_BASE = 'https://' + 'kvdb.' + 'io/4vX9mN2pL7qR5tW8yB3z/';
const CLAVE_LOBBY = 'jassorianoleeng_lobby_salas';

// Verifica que el bucket exista en kvdb.io; si no existe, lo inicializa una sola vez
async function asegurarBucket() {
    try {
        const test = await fetch(URL_KV_BASE + CLAVE_LOBBY + '?t=' + Date.now());
        if (test.status === 404) {
            // Creamos el bucket inicializando la clave del lobby
            await fetch('https://' + 'kvdb.' + 'io', { method: 'POST' });
        }
    } catch (e) { }
}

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

        // Usamos jsonblob.com como almacén JSON anónimo sin registro que devuelve un ID real al instante
        const resBlob = await fetch('https://' + 'jsonblob.' + 'com/api/jsonBlob', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
                codigo: codigoSala,
                anfitrion: nombreAnfitrion,
                host: window.peerConnection.localDescription,
                guest: null
            })
        });

        const urlSalaReal = resBlob.headers.get('Location') || ('https://' + 'jsonblob.' + 'com/api/jsonBlob/' + resBlob.url.split('/').pop());

        // Publicamos el enlace de esta sala en un canal público de ntfy solo para anunciar el ID corto
        const idBlob = urlSalaReal.split('/').pop();
        fetch('https://' + 'ntfy.' + 'sh/jassorianoleeng_lobby_v2', {
            method: 'POST',
            body: JSON.stringify({ codigo: codigoSala, anfitrion: nombreAnfitrion, blobId: idBlob, hora: Date.now() })
        });

        // Escuchamos cada 2 segundos en nuestra sala JSON privada hasta que el invitado escriba su respuesta
        let intentos = 0;
        const intervaloEspera = setInterval(async () => {
            intentos++;
            if (intentos > 90 || !window.peerConnection || window.peerConnection.connectionState === 'connected') {
                clearInterval(intervaloEspera);
                return;
            }
            try {
                const resSala = await fetch(urlSalaReal + '?t=' + Date.now());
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
        }, 2000);
    };

    window.peerConnection.onicecandidate = e => { if (!e.candidate) publicarSala(); };
    window.peerConnection.createOffer()
        .then(offer => window.peerConnection.setLocalDescription(offer))
        .then(() => setTimeout(publicarSala, 1500));
}

// 2. INVITADO: Consulta las salas anunciadas y permite entrar con 1 clic
async function unirseSalaInternetInvitado() {
    const contenedor = document.getElementById('webrtc-flow');
    if (!contenedor) return;

    contenedor.innerHTML = `
        <p style="color:#38bdf8; font-weight:bold;">🔍 Buscando partidas abiertas...</p>
        <div id="lista-salas-activas" style="margin:10px 0;"></div>
        <p id="estado-join-net" style="font-size:0.9em; margin-top:8px;"></p>
    `;

    try {
        const resp = await fetch('https://' + 'ntfy.' + 'sh/jassorianoleeng_lobby_v2/json?poll=1&since=5m');
        const texto = await resp.text();
        const lineas = texto.trim().split('\n').filter(Boolean);
        const salas = new Map();

        for (const linea of lineas) {
            try {
                const obj = JSON.parse(linea);
                if (obj.message) {
                    const info = JSON.parse(obj.message);
                    if (info.blobId) salas.set(info.codigo, info);
                }
            } catch (err) { }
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
                <button type="button" onclick="conectarConBlob('${sala.blobId}', '${sala.codigo}')" class="btn-menu local" style="margin-bottom:8px;">
                    🟢 Unirse a ${sala.anfitrion} (Sala #${sala.codigo})
                </button>
            `;
        });
        htmlBotones += `<button type="button" onclick="unirseSalaInternetInvitado()" class="btn-menu secundario" style="padding:6px 12px; font-size:0.8em;">🔄 Refrescar</button>`;
        listaDiv.innerHTML = htmlBotones;

    } catch (e) {
        document.getElementById('lista-salas-activas').innerHTML = `
            <p style="color:#f87171;">Error al consultar el lobby.</p>
            <button type="button" onclick="unirseSalaInternetInvitado()" class="btn-menu secundario">🔄 Reintentar</button>
        `;
    }
}

async function conectarConBlob(blobId, codigo) {
    const estado = document.getElementById('estado-join-net');
    const urlSalaReal = 'https://' + 'jsonblob.' + 'com/api/jsonBlob/' + blobId;
    if (estado) estado.innerHTML = `<span style="color:#38bdf8;">⏳ Conectando a la sala #${codigo}...</span>`;

    try {
        const resp = await fetch(urlSalaReal + '?t=' + Date.now());
        if (!resp.ok) {
            if (estado) estado.innerHTML = `<span style="color:#f87171;">❌ La sala #${codigo} ya no está disponible.</span>`;
            return;
        }

        const datosSala = await resp.json();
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
            await fetch(urlSalaReal, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({
                    codigo: datosSala.codigo,
                    anfitrion: datosSala.anfitrion,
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
