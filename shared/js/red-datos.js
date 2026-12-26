// Para la oferta (Anfitrión -> Invitado, que se lee con la cámara nativa)
function empaquetarSDP(desc) {
    const lineasUtiles = desc.sdp.split('\r\n').filter(l =>
        l.startsWith('v=') ||
        l.startsWith('o=') ||
        l.startsWith('s=') ||
        l.startsWith('t=') ||
        l.startsWith('a=group') ||
        l.startsWith('m=application') ||
        l.startsWith('c=') ||
        l.startsWith('a=ice-ufrag') ||
        l.startsWith('a=ice-pwd') ||
        l.startsWith('a=fingerprint') ||
        l.startsWith('a=setup') ||
        l.startsWith('a=mid') ||
        l.startsWith('a=sctp-port') ||
        l.startsWith('a=candidate')
    ).join('\r\n') + '\r\n';

    return btoa(JSON.stringify({ type: desc.type, sdp: lineasUtiles }))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function desempaquetarSDP(str) {
    let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) base64 += '=';
    return JSON.parse(atob(base64));
}

// Para la respuesta (Invitado -> Anfitrión): ~165 caracteres para que el QR tenga cuadraditos grandes
function empaquetarRespuestaLigera(desc) {
    const lineas = desc.sdp.split('\r\n');
    const oLine = (lineas.find(l => l.startsWith('o=')) || 'o=- 0 0 IN IP4 127.0.0.1');
    const ufrag = (lineas.find(l => l.startsWith('a=ice-ufrag:')) || '').split(':')[1] || '';
    const pwd = (lineas.find(l => l.startsWith('a=ice-pwd:')) || '').split(':')[1] || '';
    const fp = (lineas.find(l => l.startsWith('a=fingerprint:')) || '').split(' ')[1] || '';

    // Recogemos todos los candidatos UDP (IP o mDNS .local de iOS)
    const cands = lineas
        .filter(l => l.startsWith('a=candidate') && l.toLowerCase().includes('udp'))
        .map(l => l.replace('a=candidate:', ''))
        .join(';');

    return `R|${oLine}|${ufrag}|${pwd}|${fp}|${cands}`;
}

function desempaquetarRespuestaLigera(textoQR) {
    if (!textoQR.startsWith('R|')) return null;
    const partes = textoQR.split('|');
    if (partes.length < 6) return null;

    const [, oLine, ufrag, pwd, fp, candsStr] = partes;
    const cands = candsStr.split(';').filter(Boolean);

    let puerto = '9';
    let ip = '172.20.10.2';
    if (cands.length > 0) {
        const p = cands[0].split(' ');
        if (p.length >= 6) {
            ip = p[4];
            puerto = p[5];
        }
    }

    const sdpLineas = [
        'v=0',
        oLine,
        's=-',
        't=0 0',
        'a=group:BUNDLE 0',
        'a=msid-semantic: WMS',
        `m=application ${puerto} UDP/DTLS/SCTP webrtc-datachannel`,
        `c=IN IP4 ${ip.endsWith('.local') ? '172.20.10.2' : ip}`,
        `a=ice-ufrag:${ufrag}`,
        `a=ice-pwd:${pwd}`,
        'a=ice-options:trickle',
        `a=fingerprint:sha-256 ${fp}`,
        'a=setup:active',
        'a=mid:0',
        'a=sctp-port:5000'
    ];

    cands.forEach(c => {
        sdpLineas.push('a=candidate:' + c);
        // Si Safari iOS ocultó la IP con .local, añadimos las IPs locales de la subred del iPhone
        if (c.includes('.local')) {
            const p = c.split(' ');
            if (p.length >= 6) {
                const portCand = p[5];
                ['172.20.10.2', '172.20.10.3', '172.20.10.4'].forEach((ipSubred, idx) => {
                    sdpLineas.push(`a=candidate:${idx + 10} 1 udp 2122260223 ${ipSubred} ${portCand} typ host generation 0`);
                });
            }
        }
    });

    sdpLineas.push('');
    return { type: 'answer', sdp: sdpLineas.join('\r\n') };
}
function obtenerURLBaseLocal() {
    let origen = window.location.origin;
    if (origen.includes('127.0.0.1') || origen.includes('localhost')) {
        origen = origen.replace('127.0.0.1', '172.20.10.1').replace('localhost', '172.20.10.1');
    }
    return origen + window.location.pathname;
}

function obtenerURLBase() {
    if (modoJuego === 'internet') {
        return window.location.origin + window.location.pathname;
    }
    return obtenerURLBaseLocal();
}