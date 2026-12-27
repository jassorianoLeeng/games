const params = new URLSearchParams(window.location.search);
const modoJuego = params.get('modo') || 'solo';
const esAnfitrion = params.get('anfitrion') === '1';

const ANIMALES_50 = [
    '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯',
    '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🐤', '🦆',
    '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋',
    '🐌', '🐞', '🐜', '🐢', '🐍', '🦎', '🦖', '🐙', '🦑', '🦐',
    '🦀', '🐡', '🐠', '🐟', '🐬', '🐳', '🦈', '🐊', '🦓', '🦍'
];

let indicesBaraja = []; // Array de 100 números (0..49) idénticos en ambos dispositivos
let estadoCasillas = Array(100).fill(0); // 0: oculta, 1: azul, 2: rojo
let seleccionadas = [];
let bloqueoToque = false;
let tableroSincronizado = false;
let miTurno = false;
let puntosAzul = 0;
let puntosRojo = 0;
let memoriaBot = {};
let intervaloSync = null;

function init() {
    if (modoJuego === 'solo') {
        document.getElementById('label-j1').innerText = 'Tú (Azul)';
        document.getElementById('label-j2').innerText = 'Bot (Rojo)';
        indicesBaraja = generarIndicesMezclados();
        dibujarTablero();
        tableroSincronizado = true;
        miTurno = true;
        actualizarEstadoTexto();
    } else if (esAnfitrion) {
        indicesBaraja = generarIndicesMezclados();
        dibujarTablero();
        document.getElementById('status').innerText = "⏳ Sincronizando tablero con el invitado...";

        // Enviamos la baraja numérica cada 1 segundo hasta que el invitado confirme que la recibió
        const enviarBaraja = () => {
            if (tableroSincronizado) {
                clearInterval(intervaloSync);
                return;
            }
            dataChannel.send(JSON.stringify({ tipo: 'init_baraja', ids: indicesBaraja }));
        };
        enviarBaraja();
        intervaloSync = setInterval(enviarBaraja, 1000);
    } else {
        document.getElementById('status').innerText = "⏳ Esperando tablero del Anfitrión...";
        intervaloSync = setInterval(() => {
            if (tableroSincronizado) {
                clearInterval(intervaloSync);
                return;
            }
            dataChannel.send(JSON.stringify({ tipo: 'pedir_baraja' }));
        }, 1000);
    }
}

function generarIndicesMezclados() {
    const lista = [];
    for (let i = 0; i < 50; i++) {
        lista.push(i, i);
    }
    for (let i = lista.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [lista[i], lista[j]] = [lista[j], lista[i]];
    }
    return lista;
}

function dibujarTablero() {
    const grid = document.getElementById('grid-caritas');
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
        st.innerText = esAnfitrion ? "🔵 ¡Tu turno! Levanta 2 caritas" : "🔴 ¡Tu turno! Levanta 2 caritas";
    } else {
        st.innerText = modoJuego === 'solo' ? "🤖 Turno del Bot..." : "📡 Turno del rival...";
    }
}
function alPulsarCarta(idx) {
    if (!tableroSincronizado || !miTurno || bloqueoToque || estadoCasillas[idx] !== 0 || seleccionadas.includes(idx)) return;

    voltearVisual(idx, true);
    seleccionadas.push(idx);
    memoriaBot[idx] = indicesBaraja[idx];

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
        carta.innerText = ANIMALES_50[indicesBaraja[idx]];
    } else {
        carta.classList.remove('volteada');
        carta.innerText = '';
    }
}

function evaluarPareja(idx1, idx2, jugadorQueTiro) {
    const esPareja = indicesBaraja[idx1] === indicesBaraja[idx2];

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
                c.innerText = ANIMALES_50[indicesBaraja[i]];
            }
        });

        if (jugadorQueTiro === 1) puntosAzul++;
        else puntosRojo++;

        document.getElementById('puntos-j1').innerText = puntosAzul;
        document.getElementById('puntos-j2').innerText = puntosRojo;

        seleccionadas = [];
        bloqueoToque = false;

        if (puntosAzul + puntosRojo === 50) {
            finalizarPartidaCaritas();
            return;
        }

        actualizarEstadoTexto();
        if (modoJuego === 'solo' && jugadorQueTiro === 2) {
            setTimeout(turnoBotCaritas, 900);
        }
    } else {
        if (typeof reproducirSonido === 'function') reproducirSonido('agua');
        setTimeout(() => {
            voltearVisual(idx1, false);
            voltearVisual(idx2, false);
            seleccionadas = [];
            bloqueoToque = false;

            if (modoJuego === 'solo') {
                miTurno = !miTurno;
                actualizarEstadoTexto();
                if (!miTurno) setTimeout(turnoBotCaritas, 700);
            } else {
                const soyYo = (esAnfitrion && jugadorQueTiro === 1) || (!esAnfitrion && jugadorQueTiro === 2);
                miTurno = !soyYo;
                actualizarEstadoTexto();
            }
        }, 1200);
    }
}

function turnoBotCaritas() {
    if (miTurno || puntosAzul + puntosRojo === 50) return;

    const libres = [];
    for (let i = 0; i < 100; i++) {
        if (estadoCasillas[i] === 0) libres.push(i);
    }
    if (libres.length < 2) return;

    let parEncontrado = null;
    for (let i = 0; i < libres.length; i++) {
        for (let j = i + 1; j < libres.length; j++) {
            const a = libres[i], b = libres[j];
            if (memoriaBot[a] !== undefined && memoriaBot[a] === memoriaBot[b]) {
                parEncontrado = [a, b];
                break;
            }
        }
        if (parEncontrado) break;
    }

    const c1 = parEncontrado ? parEncontrado[0] : libres[Math.floor(Math.random() * libres.length)];
    voltearVisual(c1, true);
    memoriaBot[c1] = indicesBaraja[c1];

    setTimeout(() => {
        let c2 = parEncontrado ? parEncontrado[1] : null;
        if (c2 === null) {
            const restantes = libres.filter(x => x !== c1);
            c2 = restantes[Math.floor(Math.random() * restantes.length)];
        }
        voltearVisual(c2, true);
        memoriaBot[c2] = indicesBaraja[c2];
        evaluarPareja(c1, c2, 2);
    }, 650);
}

function finalizarPartidaCaritas() {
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

function procesarMensajeJuego(msg) {
    if (msg.tipo === 'init_baraja' && !esAnfitrion) {
        if (!tableroSincronizado) {
            indicesBaraja = msg.ids;
            dibujarTablero();
            tableroSincronizado = true;
            miTurno = false;
            actualizarEstadoTexto();
        }
        dataChannel.send(JSON.stringify({ tipo: 'baraja_ok' }));
    } else if (msg.tipo === 'baraja_ok' && esAnfitrion) {
        if (!tableroSincronizado) {
            tableroSincronizado = true;
            miTurno = true;
            actualizarEstadoTexto();
        }
    } else if (msg.tipo === 'pedir_baraja' && esAnfitrion && indicesBaraja.length === 100) {
        dataChannel.send(JSON.stringify({ tipo: 'init_baraja', ids: indicesBaraja }));
    } else if (msg.tipo === 'voltear') {
        if (seleccionadas.includes(msg.idx)) return;
        voltearVisual(msg.idx, true);
        seleccionadas.push(msg.idx);
        if (seleccionadas.length === 2) {
            bloqueoToque = true;
            evaluarPareja(seleccionadas[0], seleccionadas[1], esAnfitrion ? 2 : 1);
        }
    }
}

window.onload = init;
