/* =========================================================
   NÚCLEO BASE WEBRTC (COMPARTIDO POR LOCAL E INTERNET)
   ========================================================= */

window.peerConnection = window.peerConnection || null;
window.dataChannel = window.dataChannel || null;
window.qrGenerado = false;

function setupWebRTC() {
    if (window.peerConnection) window.peerConnection.close();
    window.qrGenerado = false;

    const stun1 = 'stun:' + 'stun.l.' + 'google.com:19302';
    const stun2 = 'stun:' + 'stun1.l.' + 'google.com:19302';

    const config = (modoJuego === 'internet')
        ? { iceServers: [{ urls: stun1 }, { urls: stun2 }] }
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

// Enrutadores que llaman al módulo correspondiente según el modo elegido
function crearPartida() {
    if (modoJuego === 'internet') crearOfertaInternet();
    else crearOfertaLocalQR();
}

function unirseAPartida() {
    if (modoJuego === 'internet') unirseSalaInternetInvitado();
    else unirseSalaLocalQR();
}
