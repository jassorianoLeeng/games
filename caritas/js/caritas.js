const params = new URLSearchParams(window.location.search);
const modoJuego = params.get('modo') || 'solo';
const esAnfitrion = params.get('anfitrion') === '1';

const NIVELES_CARITAS = {
    1: { lado: 6, parejas: 18, font: 'clamp(1.4rem, 7vw, 1.9rem)' },
    2: { lado: 7, parejas: 24, font: 'clamp(1.25rem, 6vw, 1.7rem)' },
    3: { lado: 8, parejas: 32, font: 'clamp(1.1rem, 5.2vw, 1.5rem)' },
    4: { lado: 9, parejas: 40, font: 'clamp(1.0rem, 4.7vw, 1.35rem)' },
    5: { lado: 10, parejas: 50, font: 'clamp(0.95rem, 4.3vw, 1.25rem)' }
};

const ANIMALES_50 = [
    '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯',
    '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🐤', '🦆',
    '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋',
    '🐌', '🐞', '🐜', '🐢', '🐍', '🦎', '🦖', '🐙', '🦑', '🦐',
    '🦀', '🐡', '🐠', '🐟', '🐬', '🐳', '🦈', '🐊', '🦓', '🦍'
];

let ladoActual = 8;
let totalCasillas = 64;
let totalParejas = 32;
let indicesBaraja = []; // -1 representa la casilla central bloqueada en tableros impares (7x7 y 9x9)
let estadoCasillas = []; // 0: oculta, 1: azul, 2: rojo, -1: centro bloqueado
let seleccionadas = [];
let bloqueoToque = false;
let tableroSincronizado = false;
let miTurno = false;
let puntosAzul = 0;
let puntosRojo = 0;
let memoriaBot = {};
let intervaloSync = null;

function init() {
    const modalNivel = document.getElementById('modal-nivel-previo');
    const contNivel = document.getElementById('contenido-nivel-previo');

    if (modoJuego === 'solo') {
        document.getElementById('label-j1').innerText = 'Tú (Azul)';
        document.getElementById('label-j2').innerText = 'Bot (Rojo)';
        if (modalNivel) modalNivel.style.display = 'flex';
        document.getElementById('status').innerText = "⏱️ Elige tamaño del tablero...";
    } else if (esAnfitrion) {
        if (modalNivel) modalNivel.style.display = 'flex';
        document.getElementById('status').innerText = "👑 Elige el nivel para empezar...";
    } else {
        if (modalNivel) modalNivel.style.display = 'flex';
        if (contNivel) {
            contNivel.innerHTML = `
                <p style="color:#f8fafc; font-size:1.1em; margin:20px 0;">
                    ⏳ <strong>Esperando a que el Anfitrión elija el tamaño del tablero...</strong>
                </p>
            `;
        }
        document.getElementById('status').innerText = "⏳ Esperando nivel del Anfitrión...";
        intervaloSync = setInterval(() => {
            if (tableroSincronizado) {
                clearInterval(intervaloSync);
                return;
            }
            dataChannel.send(JSON.stringify({ tipo: 'pedir_baraja' }));
        }, 1000);
    }
}

function confirmarNivelCaritas(nivelElegido) {
    const cfg = NIVELES_CARITAS[nivelElegido] || NIVELES_CARITAS[3];
    ladoActual = cfg.lado;
    totalParejas = cfg.parejas;
    totalCasillas = ladoActual * ladoActual;
    indicesBaraja = generarIndicesMezclados(ladoActual, totalParejas);

    const modalNivel = document.getElementById('modal-nivel-previo');
    if (modalNivel) modalNivel.style.display = 'none';

    dibujarTablero(ladoActual, cfg.font);

    if (modoJuego === 'solo') {
        tableroSincronizado = true;
        miTurno = true;
        actualizarEstadoTexto();
    } else {
        document.getElementById('status').innerText = "⏳ Sincronizando tablero con el invitado...";
        const enviarBaraja = () => {
            if (tableroSincronizado) {
                clearInterval(intervaloSync);
                return;
            }
            dataChannel.send(JSON.stringify({
                tipo: 'init_baraja',
                nivel: nivelElegido,
                ids: indicesBaraja
            }));
        };
        enviarBaraja();
        intervaloSync = setInterval(enviarBaraja, 1000);
    }
}

function generarIndicesMezclados(lado, numParejas) {
    // Elegimos 'numParejas' animales distintos al azar de los 50 disponibles
    const pool = [...Array(50).keys()];
    for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const elegidos = pool.slice(0, numParejas);

    const lista = [];
    elegidos.forEach(id => lista.push(id, id));

    for (let i = lista.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [lista[i], lista[j]] = [lista[j], lista[i]];
    }

    // Si el tablero es impar (7x7 o 9x9), insertamos -1 justo en el centro
    if ((lado * lado) % 2 !== 0) {
        const idxCentro = Math.floor((lado * lado) / 2);
        lista.splice(idxCentro, 0, -1);
    }

    return lista;
}

function dibujarTablero(lado, fontSize) {
    const grid = document.getElementById('grid-caritas');
    grid.style.gridTemplateColumns = `repeat(${lado}, 1fr)`;
    grid.style.gridTemplateRows = `repeat(${lado}, 1fr)`;
    grid.innerHTML = '';

    estadoCasillas = Array(lado * lado).fill(0);

    for (let i = 0; i < lado * lado; i++) {
        const div = document.createElement('div');
        div.className = 'carta';
        div.dataset.idx = i;
        div.style.fontSize = fontSize;

        if (indicesBaraja[i] === -1) {
            estadoCasillas[i] = -1;
            div.classList.add('bloqueada-centro');
            div.innerText = '⭐';
        } else {
            div.addEventListener('click', () => alPulsarCarta(i));
        }
        grid.appendChild(div);
    }
}

function actualizarEstadoTexto() {
    if (puntosAzul + puntosRojo === totalParejas) return;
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

        if (puntosAzul + puntosRojo === totalParejas) {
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
    if (miTurno || puntosAzul + puntosRojo === totalParejas) return;

    const libres = [];
    for (let i = 0; i < totalCasillas; i++) {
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
            const cfg = NIVELES_CARITAS[msg.nivel] || NIVELES_CARITAS[3];
            ladoActual = cfg.lado;
            totalParejas = cfg.parejas;
            totalCasillas = ladoActual * ladoActual;
            indicesBaraja = msg.ids;

            const modalNivel = document.getElementById('modal-nivel-previo');
            if (modalNivel) modalNivel.style.display = 'none';

            dibujarTablero(ladoActual, cfg.font);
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
    } else if (msg.tipo === 'pedir_baraja' && esAnfitrion && indicesBaraja.length > 0) {
        const nivelActual = Object.keys(NIVELES_CARITAS).find(k => NIVELES_CARITAS[k].lado === ladoActual) || 3;
        dataChannel.send(JSON.stringify({ tipo: 'init_baraja', nivel: nivelActual, ids: indicesBaraja }));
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
