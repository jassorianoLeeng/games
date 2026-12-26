var modoJuego = 'solo';
var miTurno = true;
var nivelActual = 3;

const params = new URLSearchParams(window.location.search);
const ofertaURL = params.get('offer');
if (params.get('modo')) modoJuego = params.get('modo');

window.onload = () => {
    if (ofertaURL) {
        document.getElementById('paso-modo').style.display = 'none';
        document.getElementById('network-panel').style.display = 'block';
        const btnCrear = document.getElementById('btn-crear-sala');
        const btnUnirse = document.getElementById('btn-unirse-sala');
        if (btnCrear) btnCrear.style.display = 'none';
        if (btnUnirse) btnUnirse.style.display = 'none';

        document.getElementById('titulo-modo-red').innerText = (modoJuego === 'internet')
            ? '🌐 Invitación por Internet'
            : '📡 Invitación Local (QR)';

        if (typeof procesarOfertaDesdeURL === 'function') {
            procesarOfertaDesdeURL(ofertaURL);
        } else {
            document.getElementById('webrtc-flow').innerHTML = '<p style="color:#ef4444;">❌ Error: No se cargó red-enlace.js</p>';
        }
    }
};

function seleccionarModoSala(modo) {
    modoJuego = modo;
    document.getElementById('paso-modo').style.display = 'none';
    if (modo === 'solo') {
        miTurno = true;
        mostrarCatalogoJuegos();
    } else {
        document.getElementById('network-panel').style.display = 'block';
        document.getElementById('titulo-modo-red').innerText = (modo === 'internet') ? '🌐 Sala por Internet (WhatsApp)' : '📡 Sala Local (QR)';
    }
}

function mostrarCatalogoJuegos() {
    document.getElementById('network-panel').style.display = 'none';
    document.getElementById('diagnostico-modal').style.display = 'none';
    document.getElementById('catalogo-juegos').style.display = 'block';
    document.getElementById('estado-sala').innerText = (modoJuego === 'solo')
        ? '👤 Modo Individual • Elige un juego'
        : (miTurno ? '👑 Anfitrión Conectado • Elige juego para ambos' : '📡 Invitado Conectado • Elige o espera juego');
}

function iniciarPartidaJuego() {
    mostrarCatalogoJuegos();
}

function lanzarJuegoEnSala(rutaJuego, titulo, desdeRival = false) {
    if (!desdeRival && typeof dataChannel !== 'undefined' && dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify({ tipo: 'abrir_juego', ruta: rutaJuego, titulo: titulo }));
    }
    document.getElementById('nombre-juego-barra').innerText = titulo;
    document.getElementById('iframe-juego').src = `${rutaJuego}?modo=${modoJuego}&anfitrion=${miTurno ? 1 : 0}&v=${Date.now()}`;
    document.getElementById('contenedor-juego-activo').style.display = 'flex';
}

function cerrarJuegoActual(avisarRival = false) {
    if (avisarRival && typeof dataChannel !== 'undefined' && dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify({ tipo: 'cerrar_juego' }));
    }
    document.getElementById('iframe-juego').src = 'about:blank';
    document.getElementById('contenedor-juego-activo').style.display = 'none';
}

function procesarMensajeJuego(msg) {
    if (msg.tipo === 'abrir_juego') {
        lanzarJuegoEnSala(msg.ruta, msg.titulo, true);
    } else if (msg.tipo === 'cerrar_juego') {
        cerrarJuegoActual(false);
    } else {
        const iframe = document.getElementById('iframe-juego');
        if (iframe && iframe.contentWindow) {
            iframe.contentWindow.postMessage({ origen: 'sala_webrtc', payload: msg }, '*');
        }
    }
}

window.addEventListener('message', event => {
    if (event.data && event.data.origen === 'juego_hijo') {
        if (typeof dataChannel !== 'undefined' && dataChannel && dataChannel.readyState === 'open') {
            dataChannel.send(JSON.stringify(event.data.payload));
        }
    }
});
