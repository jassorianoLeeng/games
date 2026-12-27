const params = new URLSearchParams(window.location.search);
const modoJuego = params.get('modo') || 'solo';
const esAnfitrion = params.get('anfitrion') === '1';

// 50 cabezas de animales distintas (x2 = 100 casillas para el tablero 10x10)
const ANIMALES_50 = [
    '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯',
    '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🐤', '🦆',
    '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋',
    '🐌', '🐞', '🐜', '🐢', '🐍', '🦎', '🦖', '🐙', '🦑', '🦐',
    '🦀', '🐡', '🐠', '🐟', '🐬', '🐳', '🦈', '🐊', '🦓', '🦍'
];

let tableroAnimales = []; // Array de 100 emojis
let estadoCasillas = Array(100).fill(0); // 0: oculta, 1: azul (anfitrión), 2: rojo (invitado)
let seleccionadas = [];
let bloqueoToque = false;
let miTurno = false;
let puntosAzul = 0; // Anfitrión
let puntosRojo = 0; // Invitado / Bot
let memoriaBot = {}; // El bot recuerda cartas vistas en modo solo

function init() {
    if (modoJuego === 'solo') {
        document.getElementById('label-j1').innerText = 'Tú (Azul)';
        document.getElementById('label-j2').innerText = 'Bot (Rojo)';
        tableroAnimales = generarBarajaMezclada();
        dibujarTablero();
        miTurno = true;
        actualizarEstadoTexto();
    } else if (esAnfitrion) {
        // El Anfitrión genera la baraja y se la envía al Invitado para que ambos tengan la misma
        tableroAnimales = generarBarajaMezclada();
        dibujarTablero();
        miTurno = true;
        actualizarEstadoTexto();
        dataChannel.send(JSON.stringify({ tipo: 'init_tablero', baraja: tableroAnimales }));
    } else {
        // El Invitado espera el tablero del Anfitrión
        document.getElementById('status').innerText = "⏳ Recibiendo tablero del Anfitrión...";
        setTimeout(() => {
            if (tableroAnimales.length === 0) {
                dataChannel.send(JSON.stringify({ tipo: 'pedir_tablero' }));
            }
        }, 1200);
    }
}

function generarBarajaMezclada() {
    const baraja = [...ANIMALES_50, ...ANIMALES_50];
    for (let i = baraja.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [baraja[i], baraja[j]] = [baraja[j], baraja[i]];
    }
    return baraja;
}

function dibujarTablero() {
    const grid = document.getElementById('grid-parejas');
    grid.innerHTML = '';
    for (let i = 0; i < 100; i++) {
        const div = document.createElement('div');
        div.className = 'carta';
        div.dataset.idx = i;
        div.addEventListener('click', () => alPulsarCarta(i));
        grid.appendChild(div);
    }
}

function actualizarEstadoTexto() {
    if (puntosAzul + puntosRojo === 50) return;
    const st = document.getElementById('status');
    if (miTurno) {
        st.innerText = esAnfitrion ? "🔵 ¡Tu turno! Levanta 2 animales" : "🔴 ¡Tu turno! Levanta 2 animales";
    } else {
        st.innerText = modoJuego === 'solo' ? "🤖 Turno del Bot..." : "📡 Turno del rival...";
    }
}
function alPulsarCarta(idx) {
    if (!miTurno || bloqueoToque || estadoCasillas[idx] !== 0 || seleccionadas.includes(idx)) return;

    voltearVisual(idx, true);
    seleccionadas.push(idx);
    memoriaBot[idx] = tableroAnimales[idx];

    if (modoJuego !== 'solo') {
        dataChannel.send(JSON.stringify({ tipo: 'voltear', idx: idx }));
    }

    if (seleccionadas.length === 2) {
        bloqueoToque = true;
        evaluarPareja(seleccionadas[0], seleccionadas[1], esAnfitrion ? 1 : 2);
    }
}

function voltearVisual(idx, mostrar) {
    const carta = document.querySelector(`.carta[data-idx='${idx}']`);
    if (!carta) return;
    if (mostrar) {
        carta.classList.add('volteada');
        carta.innerText = tableroAnimales[idx];
    } else {
        carta.classList.remove('volteada');
        carta.innerText = '';
    }
}

function evaluarPareja(idx1, idx2, jugadorQueTiro) {
    const esPareja = tableroAnimales[idx1] === tableroAnimales[idx2];

    if (esPareja) {
        if (typeof reproducirSonido === 'function') reproducirSonido('impacto');
        estadoCasillas[idx1] = jugadorQueTiro;
        estadoCasillas[idx2] = jugadorQueTiro;

        const claseColor = (jugadorQueTiro === 1) ? 'acierto-azul' : 'acierto-rojo';
        [idx1, idx2].forEach(i => {
            const c = document.querySelector(`.carta[data-idx='${i}']`);
            if (c) {
                c.classList.remove('volteada');
                c.classList.add(claseColor);
                c.innerText = tableroAnimales[i];
            }
        });

        if (jugadorQueTiro === 1) puntosAzul++;
        else puntosRojo++;

        document.getElementById('puntos-j1').innerText = puntosAzul;
        document.getElementById('puntos-j2').innerText = puntosRojo;

        seleccionadas = [];
        bloqueoToque = false;

        if (puntosAzul + puntosRojo === 50) {
            finalizarPartidaParejas();
            return;
        }

        // Quien acierta repite turno
        actualizarEstadoTexto();
        if (modoJuego === 'solo' && jugadorQueTiro === 2) {
            setTimeout(turnoBotParejas, 900);
        }
    } else {
        if (typeof reproducirSonido === 'function') reproducirSonido('agua');
        setTimeout(() => {
            voltearVisual(idx1, false);
            voltearVisual(idx2, false);
            seleccionadas = [];
            bloqueoToque = false;

            // Cambio de turno
            if (modoJuego === 'solo') {
                miTurno = !miTurno;
                actualizarEstadoTexto();
                if (!miTurno) setTimeout(turnoBotParejas, 700);
            } else {
                const soyYo = (esAnfitrion && jugadorQueTiro === 1) || (!esAnfitrion && jugadorQueTiro === 2);
                miTurno = !soyYo;
                actualizarEstadoTexto();
            }
        }, 1200);
    }
}

// Inteligencia sencilla del Bot para modo Solo
function turnoBotParejas() {
    if (miTurno || puntosAzul + puntosRojo === 50) return;

    const libres = [];
    for (let i = 0; i < 100; i++) {
        if (estadoCasillas[i] === 0) libres.push(i);
    }
    if (libres.length < 2) return;

    // Buscar si el bot recuerda alguna pareja libre
    let parEncontrado = null;
    for (let i = 0; i < libres.length; i++) {
        for (let j = i + 1; j < libres.length; j++) {
            const a = libres[i], b = libres[j];
            if (memoriaBot[a] && memoriaBot[a] === memoriaBot[b]) {
                parEncontrado = [a, b];
                break;
            }
        }
        if (parEncontrado) break;
    }

    const c1 = parEncontrado ? parEncontrado[0] : libres[Math.floor(Math.random() * libres.length)];
    voltearVisual(c1, true);
    memoriaBot[c1] = tableroAnimales[c1];

    setTimeout(() => {
        let c2 = parEncontrado ? parEncontrado[1] : null;
        if (c2 === null) {
            const restantes = libres.filter(x => x !== c1);
            c2 = restantes[Math.floor(Math.random() * restantes.length)];
        }
        voltearVisual(c2, true);
        memoriaBot[c2] = tableroAnimales[c2];
        evaluarPareja(c1, c2, 2);
    }, 650);
}

function finalizarPartidaParejas() {
    const modal = document.getElementById('game-over-screen');
    const titulo = document.getElementById('game-over-title');
    const msg = document.getElementById('game-over-msg');
    modal.style.display = 'flex';

    if (puntosAzul === puntosRojo) {
        titulo.innerText = "🤝 ¡EMPATE!";
        titulo.style.color = "#38bdf8";
    } else {
        const ganoAzul = puntosAzul > puntosRojo;
        const ganeYo = (modoJuego === 'solo') ? ganoAzul : (esAnfitrion ? ganoAzul : !ganoAzul);
        titulo.innerText = ganeYo ? "🏆 ¡VICTORIA!" : "❌ ¡DERROTA!";
        titulo.style.color = ganeYo ? "#4ade80" : "#f87171";
        if (ganeYo && typeof tocarMelodia === 'function') {
            tocarMelodia([261.6, 329.6, 392.0, 523.3], [0.2, 0.2, 0.2, 0.5]);
        }
    }
    msg.innerText = `🔵 Anfitrión: ${puntosAzul} parejas  •  🔴 Invitado: ${puntosRojo} parejas`;
}

// Puente con bridge-juego.js
function procesarMensajeJuego(msg) {
    if (msg.tipo === 'init_tablero') {
        tableroAnimales = msg.baraja;
        dibujarTablero();
        miTurno = false;
        actualizarEstadoTexto();
    } else if (msg.tipo === 'pedir_tablero' && esAnfitrion && tableroAnimales.length > 0) {
        dataChannel.send(JSON.stringify({ tipo: 'init_tablero', baraja: tableroAnimales }));
    } else if (msg.tipo === 'voltear') {
        voltearVisual(msg.idx, true);
        seleccionadas.push(msg.idx);
        if (seleccionadas.length === 2) {
            evaluarPareja(seleccionadas[0], seleccionadas[1], esAnfitrion ? 2 : 1);
        }
    }
}

window.onload = init;
