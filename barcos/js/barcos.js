const params = new URLSearchParams(window.location.search);
const modoJuego = params.get('modo') || 'solo';
const esAnfitrion = params.get('anfitrion') === '1';

const SIZE = 10;
const CASILLAS_TOTALES_BARCOS = 17;

const NIVELES = {
    1: { espera: 5000, contesta: 10 },
    2: { espera: 4000, contesta: 8 },
    3: { espera: 3000, contesta: 6 },
    4: { espera: 2000, contesta: 4 },
    5: { espera: 1000, contesta: 2 }
};

let nivelActual = 3;
let intervaloReloj = null;
let segundosRestantes = 6;

let miMapa = Array(SIZE).fill().map(() => Array(SIZE).fill(0));
let rivalMapa = Array(SIZE).fill().map(() => Array(SIZE).fill(0));
let misAciertos = 0;
let aciertosRival = 0;
let miTurno = false;
let juegoTerminado = false;

function detenerTemporizadorTurno() {
    if (intervaloReloj) {
        clearInterval(intervaloReloj);
        intervaloReloj = null;
    }
    const timerBox = document.getElementById('timer-box');
    if (timerBox) timerBox.style.display = 'none';
}

function iniciarTemporizadorTurno() {
    detenerTemporizadorTurno();
    if (juegoTerminado || !miTurno) return;

    segundosRestantes = NIVELES[nivelActual].contesta;
    const timerBox = document.getElementById('timer-box');
    const spanTiempo = document.getElementById('tiempo-restante');

    if (timerBox) timerBox.style.display = 'inline-block';
    if (spanTiempo) spanTiempo.innerText = segundosRestantes;

    intervaloReloj = setInterval(() => {
        segundosRestantes--;
        if (spanTiempo) spanTiempo.innerText = segundosRestantes;

        if (segundosRestantes <= 0) {
            perderTurnoPorTiempo();
        }
    }, 1000);
}

function perderTurnoPorTiempo() {
    detenerTemporizadorTurno();
    if (!miTurno || juegoTerminado) return;

    miTurno = false;
    if (typeof reproducirSonido === 'function') reproducirSonido('agua');
    document.getElementById('status').innerText = "⏰ ¡Tiempo agotado! Pierdes el turno.";
    document.getElementById('wrapper-rival').classList.add('atenuado');
    enfocarYDesplazar('wrapper-mio');

    if (modoJuego === 'solo') {
        setTimeout(disparoBot, 1000);
    } else if (dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify({ tipo: 'pierde_turno' }));
    }
}

function recibirCambioTurnoPorTiempo() {
    if (juegoTerminado) return;
    document.getElementById('wrapper-rival').classList.remove('atenuado');
    enfocarYDesplazar('wrapper-rival');
    document.getElementById('status').innerText = "⏰ ¡El rival agotó su tiempo! Tu turno.";
    miTurno = true;
    iniciarTemporizadorTurno();
}

function init() {
    crearTableroHTML('my-board', false);
    crearTableroHTML('rival-board', true);

    const barcos = new Array(5, 4, 3, 3, 2);
    colocarFlotaAleatoria(miMapa, barcos);
    colocarFlotaAleatoria(rivalMapa, barcos);
    pintarMisBarcos();

    const modalNivel = document.getElementById('modal-nivel-previo');
    const contNivel = document.getElementById('contenido-nivel-previo');

    if (modoJuego === 'solo') {
        if (modalNivel) modalNivel.style.display = 'flex';
        document.getElementById('status').innerText = "⏱️ Elige nivel para comenzar...";
    } else if (esAnfitrion) {
        if (modalNivel) modalNivel.style.display = 'flex';
        document.getElementById('status').innerText = "👑 Elige el nivel de la partida...";
    } else {
        if (modalNivel) modalNivel.style.display = 'flex';
        if (contNivel) {
            contNivel.innerHTML = `
                <p style="color:#f8fafc; font-size:1.1em; margin:20px 0;">
                    ⏳ <strong>Esperando a que el Anfitrión elija el nivel de velocidad...</strong>
                </p>
            `;
        }
        document.getElementById('status').innerText = "⏳ Esperando nivel del Anfitrión...";
    }
}

function confirmarNivelYEmpezar(nivelElegido) {
    if (modoJuego !== 'solo' && dataChannel && dataChannel.readyState === 'open') {
        dataChannel.send(JSON.stringify({ tipo: 'nivel_elegido', nivel: nivelElegido }));
    }
    arrancarCombateConNivel(nivelElegido);
}

function arrancarCombateConNivel(nivelElegido) {
    nivelActual = parseInt(nivelElegido) || 3;
    const modalNivel = document.getElementById('modal-nivel-previo');
    if (modalNivel) modalNivel.style.display = 'none';

    if (modoJuego === 'solo') {
        miTurno = true;
        enfocarYDesplazar('wrapper-rival');
        document.getElementById('status').innerText = `🚀 Nivel ${nivelActual} • ¡Tu turno! Dispara.`;
        iniciarTemporizadorTurno();
    } else {
        miTurno = esAnfitrion;
        if (miTurno) {
            enfocarYDesplazar('wrapper-rival');
            document.getElementById('status').innerText = `🚀 Nivel ${nivelActual} • ¡Tu turno! Dispara.`;
            iniciarTemporizadorTurno();
        } else {
            document.getElementById('wrapper-rival').classList.add('atenuado');
            enfocarYDesplazar('wrapper-mio');
            document.getElementById('status').innerText = `📡 Nivel ${nivelActual} • Turno del rival...`;
        }
    }
}

function enfocarYDesplazar(idWrapper) {
    document.getElementById('wrapper-rival').classList.remove('enfocado');
    document.getElementById('wrapper-mio').classList.remove('enfocado');
    const el = document.getElementById(idWrapper);
    if (el) {
        el.classList.add('enfocado');
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

function crearTableroHTML(idContenedor, esRival) {
    const cont = document.getElementById(idContenedor);
    if (!cont) return;
    cont.innerHTML = '';
    for (let f = 0; f < SIZE; f++) {
        for (let c = 0; c < SIZE; c++) {
            const cell = document.createElement('div');
            cell.classList.add('cell');
            cell.dataset.fila = f;
            cell.dataset.col = c;
            if (esRival) {
                cell.addEventListener('click', () => miDisparo(cell, f, c));
            }
            cont.appendChild(cell);
        }
    }
}
function colocarFlotaAleatoria(mapa, listaBarcos) {
    listaBarcos.forEach(tam => {
        let colocado = false, intentos = 0;
        while (!colocado && intentos < 100) {
            intentos++;
            const esH = Math.random() < 0.5;
            const f = Math.floor(Math.random() * (esH ? SIZE : SIZE - tam + 1));
            const c = Math.floor(Math.random() * (esH ? SIZE - tam + 1 : SIZE));
            let libre = true;

            for (let i = 0; i < tam; i++) {
                if (mapa[esH ? f : f + i][esH ? c + i : c] === 1) {
                    libre = false;
                    break;
                }
            }
            if (libre) {
                for (let i = 0; i < tam; i++) {
                    mapa[esH ? f : f + i][esH ? c + i : c] = 1;
                }
                colocado = true;
            }
        }
    });
}

function pintarMisBarcos() {
    document.querySelectorAll('#my-board .cell').forEach(cell => {
        const f = parseInt(cell.dataset.fila);
        const c = parseInt(cell.dataset.col);
        if (miMapa[f][c] === 1) cell.classList.add('barco');
    });
}

function miDisparo(casilla, f, c) {
    if (!miTurno || juegoTerminado || casilla.classList.contains('agua') || casilla.classList.contains('tocado')) return;

    detenerTemporizadorTurno();
    const tiempoEspera = NIVELES[nivelActual].espera;

    if (modoJuego !== 'solo') {
        miTurno = false;
        dataChannel.send(JSON.stringify({ tipo: 'disparo', f: f, c: c }));
        return;
    }

    if (rivalMapa[f][c] === 1) {
        casilla.classList.add('tocado');
        if (typeof reproducirSonido === 'function') reproducirSonido('impacto');
        misAciertos++;
        if (misAciertos === CASILLAS_TOTALES_BARCOS) {
            finPartida(true);
            return;
        }
        document.getElementById('status').innerText = "💥 ¡Tocado! Sigues jugando.";
        iniciarTemporizadorTurno();
    } else {
        casilla.classList.add('agua');
        if (typeof reproducirSonido === 'function') reproducirSonido('agua');
        document.getElementById('status').innerText = `💧 ¡Agua! Espera ${tiempoEspera / 1000}s...`;
        miTurno = false;
        document.getElementById('wrapper-rival').classList.add('atenuado');
        setTimeout(() => {
            if (juegoTerminado) return;
            enfocarYDesplazar('wrapper-mio');
            setTimeout(disparoBot, 500);
        }, tiempoEspera);
    }
}

function disparoBot() {
    if (juegoTerminado) return;
    const tiempoEspera = NIVELES[nivelActual].espera;
    let f, c, casilla;
    do {
        f = Math.floor(Math.random() * SIZE);
        c = Math.floor(Math.random() * SIZE);
        casilla = document.querySelector(`#my-board .cell[data-fila='${f}'][data-col='${c}']`);
    } while (casilla.classList.contains('agua') || casilla.classList.contains('tocado'));

    if (miMapa[f][c] === 1) {
        casilla.classList.add('tocado');
        if (typeof reproducirSonido === 'function') reproducirSonido('impacto');
        aciertosRival++;
        if (aciertosRival === CASILLAS_TOTALES_BARCOS) {
            finPartida(false);
            return;
        }
        document.getElementById('status').innerText = `🚨 Te dieron en (${f + 1},${c + 1}).`;
        setTimeout(disparoBot, 1500);
    } else {
        casilla.classList.add('agua');
        if (typeof reproducirSonido === 'function') reproducirSonido('agua');
        document.getElementById('status').innerText = `🚀 El bot falló. Espera ${tiempoEspera / 1000}s...`;
        setTimeout(() => {
            if (juegoTerminado) return;
            document.getElementById('wrapper-rival').classList.remove('atenuado');
            enfocarYDesplazar('wrapper-rival');
            document.getElementById('status').innerText = "🚀 ¡Tu turno!";
            miTurno = true;
            iniciarTemporizadorTurno();
        }, tiempoEspera);
    }
}

function recAtaque(f, c) {
    const tiempoEspera = NIVELES[nivelActual].espera;
    const casilla = document.querySelector(`#my-board .cell[data-fila='${f}'][data-col='${c}']`);
    const hit = miMapa[f][c] === 1;

    if (hit) {
        casilla.classList.add('tocado');
        if (typeof reproducirSonido === 'function') reproducirSonido('impacto');
        aciertosRival++;
    } else {
        casilla.classList.add('agua');
        if (typeof reproducirSonido === 'function') reproducirSonido('agua');
    }

    const fin = aciertosRival === CASILLAS_TOTALES_BARCOS;
    dataChannel.send(JSON.stringify({ tipo: 'resultado', f: f, c: c, hit: hit, fin: fin }));

    if (fin) {
        finPartida(false);
        return;
    }

    if (hit) {
        document.getElementById('status').innerText = `🚨 Te dieron en (${f + 1},${c + 1}).`;
        enfocarYDesplazar('wrapper-mio');
    } else {
        document.getElementById('status').innerText = `🚀 Falló el rival. Espera ${tiempoEspera / 1000}s...`;
        setTimeout(() => {
            if (juegoTerminado) return;
            document.getElementById('wrapper-rival').classList.remove('atenuado');
            enfocarYDesplazar('wrapper-rival');
            document.getElementById('status').innerText = "🚀 ¡Tu turno!";
            miTurno = true;
            iniciarTemporizadorTurno();
        }, tiempoEspera);
    }
}

function procRes(f, c, hit, fin) {
    const tiempoEspera = NIVELES[nivelActual].espera;
    const casilla = document.querySelector(`#rival-board .cell[data-fila='${f}'][data-col='${c}']`);

    if (hit) {
        casilla.classList.add('tocado');
        if (typeof reproducirSonido === 'function') reproducirSonido('impacto');
        misAciertos++;
        if (fin) {
            finPartida(true);
            return;
        }
        document.getElementById('status').innerText = "💥 ¡Tocado! Sigues jugando.";
        miTurno = true;
        enfocarYDesplazar('wrapper-rival');
        iniciarTemporizadorTurno();
    } else {
        casilla.classList.add('agua');
        if (typeof reproducirSonido === 'function') reproducirSonido('agua');
        document.getElementById('status').innerText = `💧 ¡Agua! Espera ${tiempoEspera / 1000}s...`;
        document.getElementById('wrapper-rival').classList.add('atenuado');
        setTimeout(() => {
            if (juegoTerminado) return;
            enfocarYDesplazar('wrapper-mio');
            document.getElementById('status').innerText = "📡 Turno del rival...";
        }, tiempoEspera);
    }
}

function finPartida(ganaste) {
    juegoTerminado = true;
    detenerTemporizadorTurno();
    document.getElementById('game-over-screen').style.display = 'flex';
    const titulo = document.getElementById('game-over-title');
    const msg = document.getElementById('game-over-msg');

    if (ganaste) {
        titulo.innerText = "🏆 ¡VICTORIA!";
        titulo.style.color = "#4ade80";
        msg.innerText = "¡Flota enemiga destruida!";
        if (typeof tocarMelodia === 'function') {
            tocarMelodia(new Array(261.6, 329.6, 392.0, 523.3), new Array(0.2, 0.2, 0.2, 0.5));
        }
    } else {
        titulo.innerText = "❌ ¡DERROTA!";
        titulo.style.color = "#f87171";
        msg.innerText = "Tu flota ha caído.";
        if (typeof tocarMelodia === 'function') {
            tocarMelodia(new Array(392.0, 349.2, 261.6), new Array(0.3, 0.3, 0.6));
        }
    }
}

function procesarMensajeJuego(msg) {
    if (msg.tipo === 'nivel_elegido') arrancarCombateConNivel(msg.nivel);
    else if (msg.tipo === 'disparo') recAtaque(msg.f, msg.c);
    else if (msg.tipo === 'resultado') procRes(msg.f, msg.c, msg.hit, msg.fin);
    else if (msg.tipo === 'pierde_turno') recibirCambioTurnoPorTiempo();
}

window.onload = init;
