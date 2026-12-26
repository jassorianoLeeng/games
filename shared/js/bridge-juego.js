/* =========================================================
   PUENTE ENTRE EL JUEGO (IFRAME) Y LA SALA WEBRTC (PARENT)
   ========================================================= */

// Simula el objeto dataChannel dentro del juego para enviar datos sin cambiar tus llamadas
var dataChannel = {
    readyState: 'open',
    send: function (jsonString) {
        try {
            const payload = JSON.parse(jsonString);
            window.parent.postMessage({ origen: 'juego_hijo', payload: payload }, '*');
        } catch (err) {
            console.error("Error al enviar mensaje desde el juego:", err);
        }
    }
};

// Recibe jugadas del rival enviadas desde la sala principal (sala.js)
window.addEventListener('message', event => {
    if (event.data && event.data.origen === 'sala_webrtc') {
        if (typeof procesarMensajeJuego === 'function') {
            procesarMensajeJuego(event.data.payload);
        }
    }
});
