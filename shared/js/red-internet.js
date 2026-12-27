/* =========================================================
   CONEXIÓN MODO INTERNET (CÓDIGO DE SALA DE 4 DÍGITOS)
   ========================================================= */

const URL_BUZON_NET = 'https://' + 'ntfy.' + 'sh/';

function crearOfertaInternet() {
    miTurno = true;
    setupWebRTC();

    window.dataChannel = window.peerConnection.createDataChannel("juego-p2p");
    configurarCanalDatos();

    const contenedor = document.getElementById('webrtc-flow');
    if (contenedor) contenedor.innerHTML = `<p style="color:#38bdf8;">⏳ Generando sala en internet...</p>`;

    const publicarSala = () => {
        if (!window.peerConnection.localDescription || window.qrGenerado) return;
        window.qrGenerado = true;

        const codigoSala = Math.floor(1000 + Math.random() * 9000).toString();
        const canal = `jassorianoleeng-sala-${codigoSala}`;

        contenedor.innerHTML = `
            <p style="color:#cbd5e1; font-size:0.95em;">Dile a tu rival que pulse <strong>2. Unirse a Sala</strong> y escriba este número:</p>
            <div style="font-size:2.6em; font-weight:900; letter-spacing:8px; color:#4ade80; background:#0f172a; border:2px dashed #38bdf8; border-radius:14px; padding:14px; margin:12px 0;">
                ${codigoSala}
            </div>
            <p id="estado-sala-net" style="color:#38bdf8; font-size:0.9em;">⏳ Esperando a que el invitado escriba el código...</p>
        `;

        fetch(URL_BUZON_NET + canal, {
            method: 'POST',
            body: JSON.stringify({ rol: 'host', sdp: window.peerConnection.localDescription })
        });

        const eventoSource = new EventSource(URL_BUZON_NET + canal + '/sse');
        eventoSource.onmessage = (event) => {
            try {
                const wrapper = JSON.parse(event.data);
                if (!wrapper.message) return;
                const datos = JSON.parse(wrapper.message);

                if (datos.rol === 'guest' && datos.sdp) {
                    eventoSource.close();
                    const estadoEl = document.getElementById('estado-sala-net');
                    if (estadoEl) estadoEl.innerText = "✅ ¡Invitado encontrado! Enlazando...";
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

function unirseSalaInternetInvitado() {
    const contenedor = document.getElementById('webrtc-flow');
    if (!contenedor) return;
    contenedor.innerHTML = `
        <p style="color:#38bdf8; font-weight:bold;">Escribe el código de 4 dígitos del Anfitrión:</p>
        <input type="tel" id="input-codigo-sala" maxlength="4" placeholder="0000"
            style="width:160px; text-align:center; font-size:2em; font-weight:bold; letter-spacing:6px; border-radius:12px; padding:10px; background:#0f172a; color:#4ade80; border:1px solid #38bdf8; margin:10px auto; display:block;">
        <button type="button" onclick="conectarConCodigo4Digitos()" class="btn-menu local">🚀 Entrar a la Sala</button>
        <p id="estado-join-net" style="font-size:0.9em; margin-top:8px;"></p>
    `;
}

async function conectarConCodigo4Digitos() {
    const codigo = (document.getElementById('input-codigo-sala').value || '').trim();
    const estado = document.getElementById('estado-join-net');
    if (codigo.length !== 4) {
        estado.innerHTML = `<span style="color:#f87171;">❌ El código debe tener 4 números.</span>`;
        return;
    }

    const canal = `jassorianoleeng-sala-${codigo}`;
    estado.innerHTML = `<span style="color:#38bdf8;">⏳ Buscando sala ${codigo}...</span>`;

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
            estado.innerHTML = `<span style="color:#f87171;">❌ No se encontró sala activa con el código ${codigo}.</span>`;
            return;
        }

        estado.innerHTML = `<span style="color:#4ade80;">✅ Sala encontrada. Conectando...</span>`;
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
        estado.innerHTML = `<span style="color:#f87171;">❌ Error de red: ${err.message}</span>`;
    }
}
